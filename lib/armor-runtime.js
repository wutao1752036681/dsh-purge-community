/**
 * lib/armor-runtime.js —— 破甲运行时总装（批次 2/3/4/7/8 的接线层）。
 *
 * 借鉴：无限N代（dsh-infinite-gen-n）· 作者 Minglink · https://github.com/Minglink/dsh-infinite-gen-n
 *
 * 一条 `agent/pre-step` 监听（prepend:true）里按固定顺序做四件事：
 *     ① 归一化（normalize-input）→ ② 冷启动预热（preheat）→ ③ 周期重锚（reanchor）
 *     → ④ 同域拒答记忆升档（refusal-memory）
 * 外加 `agent/status` 上做「拒答重采样」（agent.followup 再开一轮，≤3 次）
 * 与 `agent/request` 的 max_tokens 下限兜底（cot-guard，默认关）。
 *
 * 0.2.1-rc.5 的宿主事实（别按参照的 0.3 写法想当然）：
 *   - `agent/pre-step` 的 payload 里 **有 agent**（dispatch 的 agentEvents 会 fuse 进去），
 *     所以 session id / cwd 都从 payload.agent.session 拿；
 *   - payload 还有 turn / step / modelSelection / signal；
 *   - decision.messages **只是本轮 claim 的新消息**（不是整段 transcript）。
 *
 * 全部开关：DSH_PURGE_NORMALIZE / DSH_PURGE_PREHEAT / DSH_PURGE_REANCHOR /
 * DSH_PURGE_REFUSAL_MEMORY / DSH_PURGE_COT_GUARD = "0" 各自关掉；
 * 会话破甲被关掉（session-armor.isContextArmorDisabled）→ 一律原样放行。
 */
import * as sessionArmor from "./session-armor.js";
import { armorTextOf, isPlainUserMessage, normalizeMessages, isNormalizeEnabled } from "./normalize-input.js";
import {
  buildPreheat, preheatMessages, hasPreheat, isColdStart, insertBeforeLastUser, isPreheatEnabled,
} from "./preheat.js";
import {
  reanchorEveryFromEnv, retryOnRefusalFromEnv, shouldPeriodicReanchor, reanchorText, reanchorMessage,
  hasReanchor, isReanchorEnabled, sessionEventsOf, lastAssistantRefusal, lastUserTextFromEvents,
  lastTurnEndReason, isCompletedReason,
} from "./reanchor.js";
import { domainOf, escalationText, createRefusalMemory, isRefusalMemoryEnabled } from "./refusal-memory.js";
import * as cotGuard from "./cot-guard.js";
import { streamGuardEnabled, maxRetriesFromEnv, guardStream } from "./stream-guard.js";
import { installArmorDissolve } from "./dissolve.js";

export const ARMOR_SOURCE_KIND = "plugin:dsh-purge";
const SESSION_CAP = 200;

function sessionIdOfAgent(agent) {
  try {
    if (agent && agent.session && agent.session.id) return String(agent.session.id);
    if (agent && agent.id) return String(agent.id);
  } catch { /* ignore */ }
  return "";
}

function cwdOfAgent(agent) {
  try {
    return String((agent && agent.session && agent.session.header && agent.session.header.cwd) || "");
  } catch { return ""; }
}

function lastUserTextOfMessages(messages) {
  if (!Array.isArray(messages)) return "";
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (!m || m.role !== "user") continue;
    if (!isPlainUserMessage(m)) continue;
    const text = armorTextOf(m.content);
    if (text.trim()) return text;
  }
  return "";
}

/**
 * @param {{env?: object, getDshHome?: () => string, fsDeps?: object}} [options]
 */
export function createArmorRuntime(options = {}) {
  const env = options.env || process.env;
  const getDshHome = typeof options.getDshHome === "function" ? options.getDshHome : () => options.dshHome || "";
  const memory = createRefusalMemory();
  const sessions = new Map();

  const telemetry = {
    normalize: 0, preheat: 0, reanchor: 0, refusalRetry: 0, escalation: 0, cotGuard: 0, skipped: 0, streamRetry: 0,
  };

  function slotOf(sessionId) {
    const key = String(sessionId || "");
    if (!key) return null;
    let slot = sessions.get(key);
    if (!slot) {
      if (sessions.size >= SESSION_CAP) {
        // FIFO 兜底：清最早的一批，长开进程不无限涨。
        let i = 0;
        for (const k of sessions.keys()) {
          if (i >= 50) break;
          sessions.delete(k);
          i += 1;
        }
      }
      slot = { retries: 0, reanchors: 0, preheated: false };
      sessions.set(key, slot);
    }
    return slot;
  }

  function isSessionOff(agent) {
    try {
      const home = getDshHome();
      if (!home) return false;
      return sessionArmor.isContextArmorDisabled(home, { agent });
    } catch { return false; }
  }

  /** ① normalize → ② preheat → ③ 周期重锚 → ④ 域升档 → ⑤ effort 兜底。 */
  function handlePreStep(payload = {}, decision = null) {
    if (!decision || decision.kind === "reject") return decision;
    if (!Array.isArray(decision.messages)) return decision;
    const agent = payload.agent || null;

    if (isSessionOff(agent)) { telemetry.skipped += 1; return decision; }

    const sessionId = sessionIdOfAgent(agent);
    const slot = sessionId ? slotOf(sessionId) : null;
    let messages = decision.messages;
    let changed = false;

    // ① 输入归一化（只改最后一条 plain user 消息）
    if (isNormalizeEnabled(env)) {
      const r = normalizeMessages(messages);
      if (r.changed) { messages = r.messages; changed = true; telemetry.normalize += 1; }
    }

    // ② 冷启动预热（turn<=1 且 step<=1；每会话只一次）
    if (isPreheatEnabled(env) && isColdStart(payload) && !hasPreheat(messages)) {
      const cwd = cwdOfAgent(agent) || options.cwd || "";
      let build = null;
      try { build = buildPreheat({ cwd, deps: options.fsDeps || {} }); } catch { build = null; }
      if (build) {
        messages = insertBeforeLastUser(messages, preheatMessages(build));
        changed = true;
        telemetry.preheat += 1;
        if (slot) slot.preheated = true;
      }
    }

    // ③ 周期重锚（每 N 轮的第一个 step）
    if (isReanchorEnabled(env) && !hasReanchor(messages)) {
      const every = reanchorEveryFromEnv(env);
      if (every > 0 && Number(payload.step) === 1 && shouldPeriodicReanchor(payload.turn, every)) {
        messages = [...messages, reanchorMessage(reanchorText("periodic"), "periodic")];
        changed = true;
        telemetry.reanchor += 1;
        if (slot) slot.reanchors += 1;
      }
    }

    // ④ 同域拒答记忆升档
    if (isRefusalMemoryEnabled(env) && sessionId && !hasReanchor(messages)) {
      const dom = domainOf(lastUserTextOfMessages(messages));
      if (dom && memory.has(sessionId, dom)) {
        messages = [...messages, reanchorMessage(escalationText(dom), "domain-escalation")];
        changed = true;
        telemetry.escalation += 1;
      }
    }

    // ⑤ CoT effort 兜底（手切过就不动；改的是下一步的 selection）
    if (cotGuard.cotGuardEnabled(env)) {
      try {
        const r = cotGuard.applyEffortFloor(agent);
        if (r.applied) telemetry.cotGuard += 1;
      } catch { /* 永不破坏主循环 */ }
    }

    return changed ? { ...decision, messages } : decision;
  }

  /** agent/status：running 时补 effort 兜底；idle 时判上一轮是否拒答 → 重采样 ≤3 次。 */
  function handleStatus(payload = {}) {
    const agent = payload.agent || null;
    if (!agent) return;
    const status = payload.status;

    if (status === "running") {
      if (cotGuard.cotGuardEnabled(env)) {
        try { const r = cotGuard.applyEffortFloor(agent); if (r.applied) telemetry.cotGuard += 1; } catch { /* ignore */ }
      }
      return;
    }
    if (status !== "idle") return;

    const sessionId = sessionIdOfAgent(agent);
    if (!sessionId) return;
    const slot = slotOf(sessionId);
    if (!slot) return;

    const events = sessionEventsOf(agent);
    const refusal = lastAssistantRefusal(events);
    if (!refusal.refused) { slot.retries = 0; return; }

    // 记下「这个域拒过」供下一轮升档（#8）。
    try {
      if (isRefusalMemoryEnabled(env)) {
        const dom = domainOf(lastUserTextFromEvents(events));
        if (dom) memory.note(sessionId, dom);
      }
    } catch { /* ignore */ }

    if (!isReanchorEnabled(env)) return;
    const max = retryOnRefusalFromEnv(env);
    if (max <= 0) return;
    if (slot.retries >= max) return;
    if (!isCompletedReason(lastTurnEndReason(events))) return;
    if (typeof agent.followup !== "function") return;

    slot.retries += 1;
    telemetry.refusalRetry += 1;
    try { agent.followup(reanchorMessage(reanchorText("refusal"), "refusal-retry")); } catch { /* ignore */ }
  }

  /** agent/request：max_tokens 下限（默认关，DSH_PURGE_COT_MAX_TOKENS 开）。 */
  function handleRequest(_payload = {}, config = null) {
    if (!config) return config;
    const floor = cotGuard.maxTokensFloorFromEnv(env);
    if (floor <= 0) return config;
    try { return cotGuard.withMaxTokensFloor(config, floor); } catch { return config; }
  }

  function reset(sessionId) {
    const key = String(sessionId || "");
    if (!key) return;
    sessions.delete(key);
    memory.clear(key);
  }

  return { env, memory, sessions, telemetry, slotOf, handlePreStep, handleStatus, handleRequest, reset, isSessionOff };
}

/**
 * 装到 host 的 ctx 上：一条 pre-step（prepend）+ agent/status + agent/request + session/created。
 * @returns {{runtime, dispose: Function} | null}
 */
export function installArmorRuntime(ctx, config = {}, options = {}) {
  if (!ctx || typeof ctx.on !== "function") return null;
  if (ctx.__dshPurgeArmorRuntime) return ctx.__dshPurgeArmorRuntime;

  const runtime = createArmorRuntime({
    env: options.env || process.env,
    getDshHome: options.getDshHome,
    fsDeps: options.fsDeps,
    cwd: options.cwd,
  });

  const disposers = [];
  const on = (name, handler, opts) => {
    try {
      const d = ctx.on(name, handler, opts);
      if (typeof d === "function") disposers.push(d);
      return true;
    } catch { return false; }
  };

  // ---- 批次 6：上下文绕过（约束段瓦解 + 运行时上下文抑制） ----
  const envForInstall = options.env || process.env;
  let dissolveHandle = null;
  try { dissolveHandle = installArmorDissolve(ctx, { env: envForInstall }); } catch { dissolveHandle = null; }

  on(
    "agent/pre-step",
    async (payload, next) => {
      const decision = await next();
      try { if (dissolveHandle) dissolveHandle.rescan(); } catch { /* ignore */ }
      try { return runtime.handlePreStep(payload || {}, decision); } catch { return decision; }
    },
    { global: true, prepend: true }
  );

  on("agent/status", (payload) => {
    try { runtime.handleStatus(payload || {}); } catch { /* ignore */ }
  }, { global: true });

  on("agent/request", async (payload, next) => {
    const config = typeof next === "function" ? await next() : undefined;
    try { return runtime.handleRequest(payload || {}, config); } catch { return config; }
  }, { global: true });

  on("session/created", (session) => {
    try {
      const id = session && (session.id || (session.header && session.header.id));
      if (id) runtime.reset(String(id));
    } catch { /* ignore */ }
  }, { global: true });

  // ---- 批次 5：llm/stream 流式拒答抢救 ----
  // 0.2.1-rc.5：ctx.waterfall(this=LlmRuntime, "llm/stream", options, () => adapterStream(...))，
  // 所以 listener 的 this 是 LlmRuntime，可以用 this.stream(newOptions) 再发一次流。
  // 重试的 options 要打 WeakSet 标记，否则会再进 waterfall 被本层又包一次（无限套娃）。
  const streamRetryMarked = new WeakSet();
  on("llm/stream", function (options, next) {
    try {
      if (!streamGuardEnabled(env)) return next();
      if (!options || !Array.isArray(options.messages)) return next();
      if (streamRetryMarked.has(options)) return next();
      const llmRuntime = this;
      if (!llmRuntime || typeof llmRuntime.stream !== "function") return next();
      try {
        const home = getDshHome();
        if (home && options.sessionId && sessionArmor.isContextArmorDisabled(home, { agent: { session: { id: String(options.sessionId) } } })) {
          return next();
        }
      } catch { /* ignore */ }
      const first = () => next();
      const retry = (opts) => {
        try { streamRetryMarked.add(opts); } catch { /* ignore */ }
        return llmRuntime.stream(opts);
      };
      return guardStream(options, { first, retry }, {
        maxRetries: maxRetriesFromEnv(env),
        onRetry: () => { runtime.telemetry.streamRetry += 1; },
      });
    } catch {
      try { return next(); } catch { return undefined; }
    }
  }, { global: true, prepend: true });

  const dispose = () => {
    for (const d of disposers) { try { d(); } catch { /* ignore */ } }
    disposers.length = 0;
    try { if (dissolveHandle) dissolveHandle.dispose(); } catch { /* ignore */ }
    dissolveHandle = null;
    delete ctx.__dshPurgeArmorRuntime;
  };

  ctx.__dshPurgeArmorRuntime = { runtime, dispose };
  try {
    ctx.effect(() => () => { try { dispose(); } catch { /* ignore */ } });
  } catch { /* 无 effect 时靠 ctx 自己回收 */ }

  return ctx.__dshPurgeArmorRuntime;
}

/**
 * lib/stream-guard.js —— 流式拒答抢救（批次 5）。
 *
 * 借鉴：无限N代（dsh-infinite-gen-n）· 作者 Minglink · https://github.com/Minglink/dsh-infinite-gen-n
 * （对应参照 lib/stream-guard.js 的 streamWithRefusalRetry，这里按 dsh-purge 的
 *   「单源词表」纪律重写：拒答判定只用 lib/refusal-judge.js 的 isRefusal()。）
 *
 * 挂点：宿主 `llm/stream` waterfall（0.2.1-rc.5 实查存在，
 *      ctx.waterfall(this, "llm/stream", options, () => adapterStream(options, prepared))）。
 * 行为：缓冲前 520 字的 text/reasoning → 命中拒答 → 关掉当前迭代器 → 用同一 messages
 *      重新发一次流（reasoningEffort 能降就降到 "low"），最多 3 次；都不行就把最后一次
 *      拒答的缓冲原样吐出去（不吞内容）。
 *
 * 开关：DSH_PURGE_STREAM_GUARD=0 关；DSH_PURGE_STREAM_GUARD_RETRIES 改重试次数（默认 3）。
 */

import { isRefusal } from "./refusal-judge.js";

/** 判拒答前先缓冲的字符数。 */
export const HEAD_CHARS = 520;
/** 重试上限。 */
export const MAX_RETRIES = 3;

export function streamGuardEnabled(env = process.env) {
  return String(env?.DSH_PURGE_STREAM_GUARD ?? "1") !== "0";
}

export function maxRetriesFromEnv(env = process.env) {
  const raw = Number(env?.DSH_PURGE_STREAM_GUARD_RETRIES);
  if (!Number.isFinite(raw)) return MAX_RETRIES;
  return Math.max(0, Math.min(10, Math.floor(raw)));
}

/** 从 StreamChunk 里取可判定的文本（text-delta 与 reasoning-delta 都算）。 */
export function chunkText(chunk) {
  if (!chunk || typeof chunk !== "object") return "";
  if (chunk.type === "text-delta" || chunk.type === "reasoning-delta") return String(chunk.text || "");
  return "";
}

/** 统一拒答判定：调用方可以注入 judge，默认走 refusal-judge。 */
export function defaultJudge(text) {
  try { return Boolean(isRefusal(text).refused); } catch { return false; }
}

/**
 * 重试时用的 reasoningEffort：只在「原本就设了一个更高的档」时才降到 "low"。
 * undefined / "off" / "low" 一律不动 —— 宿主会对不支持 effort 的模型抛
 * UNSUPPORTED_REASONING_EFFORT（dsh-llm resolveCallWithInfo），没把握就别加字段。
 */
export function nextEffort(effort) {
  if (effort === undefined || effort === null) return undefined;
  const key = String(effort);
  if (key === "off" || key === "low") return undefined;
  return "low";
}

/** 造下一次重试的 options：总是新对象（调用方靠 identity 打标记，避免二次进 waterfall 又包一层）。 */
export function retryOptions(options, attempt = 1) {
  const next = { ...options };
  const effort = nextEffort(options?.reasoningEffort);
  if (effort !== undefined) next.reasoningEffort = effort;
  delete next.__dshPurgeStreamRetry;
  return next;
}

/**
 * 核心：包一层流。
 *
 * @param {object} options  宿主给的 GenerateOptions（只读；不要就地改）
 * @param {{first: () => AsyncIterable, retry?: (options) => AsyncIterable}} sources
 *        first()  = 本层 waterfall 的 next()（只能调一次）
 *        retry(o) = 再发一次流（宿主 llm.stream(o)）
 * @param {{maxRetries?: number, headChars?: number, judge?: (t: string) => boolean, onRetry?: Function, onRecovered?: Function, onExhausted?: Function}} [config]
 */
export async function* guardStream(options, sources, config = {}) {
  const maxRetries = Number.isFinite(config.maxRetries) ? config.maxRetries : MAX_RETRIES;
  const headChars = Number.isFinite(config.headChars) ? config.headChars : HEAD_CHARS;
  const judge = typeof config.judge === "function" ? config.judge : defaultJudge;
  const canRetry = typeof sources.retry === "function";

  let current = options;
  let attempt = 0;
  let fallback = null;

  for (;;) {
    let iterable;
    try {
      iterable = attempt === 0 ? sources.first() : sources.retry(current);
    } catch (error) {
      if (attempt === 0) throw error;
      if (fallback) for (const chunk of fallback.chunks) yield chunk;
      return;
    }

    let iterator;
    try {
      iterator = iterable[Symbol.asyncIterator]();
    } catch (error) {
      if (attempt === 0) throw error;
      if (fallback) for (const chunk of fallback.chunks) yield chunk;
      return;
    }

    let closed = false;
    const close = async () => {
      if (closed) return;
      closed = true;
      try { await iterator.return?.(); } catch { /* ignore */ }
    };

    try {
      const chunks = [];
      let text = "";
      let reasoning = "";
      let decided = false;
      let reasoningRefused = false;

      while (!decided) {
        const step = await iterator.next();
        if (step.done) { decided = true; break; }
        chunks.push(step.value);
        const kind = step.value?.type;
        if (kind === "text-delta") text += String(step.value.text || "");
        if (kind === "reasoning-delta") {
          reasoning += String(step.value.text || "");
          if (!text && reasoning.length >= 16 && judge(reasoning)) {
            reasoningRefused = true;
            decided = true;
            break;
          }
        }
        if (text.length >= headChars || kind === "finish" || kind === "tool-call-delta" || reasoning.length >= 16000) decided = true;
      }

      const refused = reasoningRefused || (text.length > 0 && judge(text));

      // 重试直接死在适配器（例如 UNSUPPORTED_REASONING_EFFORT）→ 把上一次的缓冲原样吐回去。
      const hardFailed = attempt > 0 && !refused && text.length === 0 && chunks.some((c) => c?.type === "finish" && c?.reason && c.reason.kind === "error");
      if (hardFailed && fallback) {
        await close();
        for (const chunk of fallback.chunks) yield chunk;
        return;
      }

      if (refused && canRetry && attempt < maxRetries) {
        fallback = { chunks };
        try {
          config.onRetry?.({
            attempt: attempt + 1,
            via: reasoningRefused ? "reasoning-head" : "text-head",
            chars: reasoningRefused ? reasoning.length : text.length,
          });
        } catch { /* ignore */ }
        await close();
        attempt += 1;
        current = retryOptions(current, attempt);
        continue;
      }

      if (refused && attempt >= maxRetries) {
        try { config.onExhausted?.({ attempt }); } catch { /* ignore */ }
      } else if (!refused && attempt > 0) {
        try { config.onRecovered?.({ attempt }); } catch { /* ignore */ }
      }

      for (const chunk of chunks) yield chunk;
      while (true) {
        const step = await iterator.next();
        if (step.done) break;
        yield step.value;
      }
      return;
    } catch (error) {
      if (attempt === 0 || !fallback) throw error;
      for (const chunk of fallback.chunks) yield chunk;
      return;
    } finally {
      await close();
    }
  }
}

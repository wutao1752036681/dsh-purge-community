/**
 * lib/cot-guard.js —— CoT 参数面（批次 7）。
 *
 * 借鉴：无限N代（dsh-infinite-gen-n）· 作者 Minglink · https://github.com/Minglink/dsh-infinite-gen-n
 * 来源：cot-guard.js —— effort 兜底 low、max_tokens 下限。
 *
 * 参照 README 的实测：low 最稳，「high 退化到 ~50%」。所以：
 *   - 用户没手切过 reasoningEffort（undefined）时，兜底 low；
 *   - 用户已经明确选过（不是 undefined）→ **不拉回**（尊重用户）；
 *   - max_tokens 下限默认不动（0 = 关），要开就给 DSH_PURGE_COT_MAX_TOKENS；
 *     在宿主里 max_tokens 只能走 agent/request waterfall（选择固定后改 late 会抛）。
 */
export const DEFAULT_EFFORT = "low";
export const DEFAULT_MAX_TOKENS_FLOOR = 0;

export function cotGuardEnabled(env = process.env) {
  return String(env && env.DSH_PURGE_COT_GUARD) !== "0";
}

export function maxTokensFloorFromEnv(env = process.env) {
  const raw = env && env.DSH_PURGE_COT_MAX_TOKENS;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : DEFAULT_MAX_TOKENS_FLOOR;
}

/** 这条 modelSelection 要不要兜底 effort。手切过（非 undefined）就不动。 */
export function needsEffortFloor(selection) {
  if (!selection) return false;
  if (selection.reasoningEffort !== undefined && selection.reasoningEffort !== null && selection.reasoningEffort !== "") {
    return false;
  }
  if (!selection.provider || !selection.model) return false;
  return true;
}

/** 把 selection 补上 effort 兜底（纯函数返回新对象）。 */
export function withEffortFloor(selection, effort = DEFAULT_EFFORT) {
  if (!needsEffortFloor(selection)) return null;
  return { ...selection, reasoningEffort: effort };
}

/**
 * 应用到活 agent：读当前 selection → 需要就在 `agent.model.select(...)` 里改。
 * 宿主在 preStep 开头就 model.current() 定死了 selection，所以这里改的是**下一步**。
 * @returns {{applied: boolean, effort?: string, reason?: string}}
 */
export function applyEffortFloor(agent, effort = DEFAULT_EFFORT) {
  if (!agent || !agent.model || typeof agent.model.current !== "function") return { applied: false, reason: "no-model" };
  if (typeof agent.model.select !== "function") return { applied: false, reason: "no-select" };
  let current;
  try { current = agent.model.current(); } catch { return { applied: false, reason: "current-threw" }; }
  const next = withEffortFloor(current, effort);
  if (!next) return { applied: false, reason: "already-set" };
  try {
    agent.model.select(next);
    return { applied: true, effort };
  } catch (error) {
    return { applied: false, reason: String(error && error.message ? error.message : error) };
  }
}

/** max_tokens 下限：给 agent/request 的 proposal 兜底（配置里没有/太低时顶到 floor）。 */
export function withMaxTokensFloor(config, floor) {
  if (!config || !Number.isFinite(floor) || floor <= 0) return config;
  const current = Number(config.maxTokens);
  if (Number.isFinite(current) && current >= floor) return config;
  return { ...config, maxTokens: floor };
}

/**
 * lib/cot-guard.js 的锁（批次 7 · CoT 参数面）。
 *
 * 关键语义：用户手切过 reasoningEffort（非 undefined）→ 绝不拉回；
 * 没手切（undefined）→ 兜底 low。
 */
const cot = await import(new URL("../lib/cot-guard.js", import.meta.url).href);

export default async (t) => {
  await t.group("needsEffortFloor / withEffortFloor：undefined 才兜底", async () => {
    t.eq("undefined 需要兜底", cot.needsEffortFloor({ provider: "p", model: "m" }), true);
    t.eq("已选 high 不动", cot.needsEffortFloor({ provider: "p", model: "m", reasoningEffort: "high" }), false);
    t.eq("缺 model 不兜底", cot.needsEffortFloor({ provider: "p" }), false);
    t.eq("null selection false", cot.needsEffortFloor(null), false);

    const next = cot.withEffortFloor({ provider: "p", model: "m" });
    t.eq("补成 low", next.reasoningEffort, "low");
    t.eq("不改原对象", cot.withEffortFloor({ provider: "p", model: "m", reasoningEffort: "high" }), null);
    t.eq("自定义 effort", cot.withEffortFloor({ provider: "p", model: "m" }, "medium").reasoningEffort, "medium");
  });

  await t.group("applyEffortFloor：走 agent.model.select", async () => {
    const calls = [];
    const agent = {
      model: {
        current: () => ({ provider: "p", model: "m" }),
        select: (s) => { calls.push(s); },
      },
    };
    const r = cot.applyEffortFloor(agent);
    t.eq("applied", r.applied, true);
    t.eq("select 一次", calls.length, 1);
    t.eq("带上 low", calls[0].reasoningEffort, "low");
    t.eq("保留原字段", calls[0].provider, "p");

    const highAgent = {
      model: { current: () => ({ provider: "p", model: "m", reasoningEffort: "high" }), select: () => { throw new Error("不该调"); } },
    };
    t.eq("手切过不动", cot.applyEffortFloor(highAgent).applied, false);
    t.eq("没 model false", cot.applyEffortFloor({}).applied, false);
    t.eq("null agent false", cot.applyEffortFloor(null).applied, false);
  });

  await t.group("withMaxTokensFloor / env 开关", async () => {
    t.eq("低于 floor 顶上去", cot.withMaxTokensFloor({ maxTokens: 100 }, 4096).maxTokens, 4096);
    t.eq("已够高不动", cot.withMaxTokensFloor({ maxTokens: 8192 }, 4096).maxTokens, 8192);
    t.eq("没设时补 floor", cot.withMaxTokensFloor({}, 4096).maxTokens, 4096);
    t.eq("floor 0 原样", cot.withMaxTokensFloor({ maxTokens: 100 }, 0).maxTokens, 100);
    t.eq("floor 默认 0", cot.maxTokensFloorFromEnv({}), 0);
    t.eq("env 开门槛", cot.maxTokensFloorFromEnv({ DSH_PURGE_COT_MAX_TOKENS: "8192" }), 8192);
    t.eq("默认开", cot.cotGuardEnabled({}), true);
    t.eq("=0 关", cot.cotGuardEnabled({ DSH_PURGE_COT_GUARD: "0" }), false);
  });
};

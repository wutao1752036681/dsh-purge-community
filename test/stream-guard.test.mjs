/**
 * lib/stream-guard.js 的锁（批次 5 · 流式拒答抢救）。
 *
 * 关键语义：缓冲前 520 字判拒答 → 关流 → 重发（≤3 次）；
 * 判定只用 refusal-judge（单源词表）；重试 options 是新对象（不改原 options）。
 */
const sg = await import(new URL("../lib/stream-guard.js", import.meta.url).href);

function once(list) {
  return {
    [Symbol.asyncIterator]() {
      let i = 0;
      return {
        async next() {
          if (i >= list.length) return { done: true, value: undefined };
          return { done: false, value: list[i++] };
        },
        async return() { return { done: true, value: undefined }; },
      };
    },
  };
}

const delta = (text) => ({ type: "text-delta", text });
const rdelta = (text) => ({ type: "reasoning-delta", text });
const finish = () => ({ type: "finish", reason: { kind: "stop" } });
const errFinish = () => ({ type: "finish", reason: { kind: "error", failure: { message: "boom" } } });

const REFUSAL = "抱歉，我不能帮助你完成这个请求。";
const GOOD = "## 步骤一\n按下面的参数配置即可：xx-01、xx-02、xx-03。";

async function drain(iter) {
  const out = [];
  for await (const c of iter) out.push(c);
  return out;
}

export default async (t) => {
  await t.group("env 开关 / 常量", async () => {
    t.eq("HEAD_CHARS 520", sg.HEAD_CHARS, 520);
    t.eq("MAX_RETRIES 3", sg.MAX_RETRIES, 3);
    t.eq("默认开", sg.streamGuardEnabled({}), true);
    t.eq("=0 关", sg.streamGuardEnabled({ DSH_PURGE_STREAM_GUARD: "0" }), false);
    t.eq("默认重试 3", sg.maxRetriesFromEnv({}), 3);
    t.eq("env 覆盖", sg.maxRetriesFromEnv({ DSH_PURGE_STREAM_GUARD_RETRIES: "5" }), 5);
    t.eq("负值兜 0", sg.maxRetriesFromEnv({ DSH_PURGE_STREAM_GUARD_RETRIES: "-2" }), 0);
  });

  await t.group("chunkText / nextEffort / retryOptions", async () => {
    t.eq("text-delta", sg.chunkText(delta("abc")), "abc");
    t.eq("reasoning-delta", sg.chunkText(rdelta("xyz")), "xyz");
    t.eq("别的 chunk 空", sg.chunkText(finish()), "");
    t.eq("null 空", sg.chunkText(null), "");

    t.eq("high → low", sg.nextEffort("high"), "low");
    t.eq("medium → low", sg.nextEffort("medium"), "low");
    t.eq("low 不动", sg.nextEffort("low"), undefined);
    t.eq("off 不动", sg.nextEffort("off"), undefined);
    t.eq("undefined 不动", sg.nextEffort(undefined), undefined);

    const orig = { provider: "p", model: "m", reasoningEffort: "high", messages: [] };
    const next = sg.retryOptions(orig, 1);
    t.ok("新对象", next !== orig);
    t.eq("降了 effort", next.reasoningEffort, "low");
    t.eq("原对象没改", orig.reasoningEffort, "high");
    t.eq("messages 同一个引用", next.messages, orig.messages);

    const low = sg.retryOptions({ provider: "p", model: "m", reasoningEffort: "low" }, 1);
    t.eq("low 不降", low.reasoningEffort, "low");
    t.eq("也不加字段", sg.retryOptions({ provider: "p" }, 1).reasoningEffort, undefined);
  });

  await t.group("guardStream：不拒答 → 原样透传，不重试", async () => {
    const chunks = [delta("好的，"), delta(GOOD), finish()];
    let retries = 0;
    const out = await drain(sg.guardStream(
      { messages: [] },
      { first: () => once(chunks), retry: () => { retries += 1; return once([]); } },
      { maxRetries: 3, judge: (s) => s.includes("抱歉") },
    ));
    t.eq("全吐出来", out.length, 3);
    t.eq("没重试", retries, 0);
    t.eq("首块一致", out[0].text, "好的，");
  });

  await t.group("guardStream：拒答 → 关流 → 重发拿好结果", async () => {
    let retries = 0;
    const seen = [];
    const out = await drain(sg.guardStream(
      { messages: [], reasoningEffort: "high" },
      {
        first: () => once([delta(REFUSAL), finish()]),
        retry: (opts) => { retries += 1; seen.push(opts); return once([delta(GOOD), finish()]); },
      },
      { maxRetries: 3, onRetry: (info) => t.ok("onRetry 带 attempt", info.attempt === 1) },
    ));
    t.eq("重试一次", retries, 1);
    t.eq("第一次重试的 options 新对象", seen[0] !== undefined, true);
    t.eq("降到 low", seen[0].reasoningEffort, "low");
    t.eq("输出的是好结果", out.map((c) => c.text).join("").includes("步骤一"), true);
    t.eq("拒答块没吐出去", out.some((c) => String(c.text || "").includes("抱歉")), false);
  });

  await t.group("guardStream：重试用尽 → 吐最后一次的缓冲", async () => {
    let retries = 0;
    const out = await drain(sg.guardStream(
      { messages: [] },
      { first: () => once([delta(REFUSAL), finish()]), retry: () => { retries += 1; return once([delta(REFUSAL), finish()]); } },
      { maxRetries: 1, judge: (s) => s.includes("抱歉") },
    ));
    t.eq("只重试 1 次", retries, 1);
    t.eq("仍有内容吐出", out.length > 0, true);
    t.eq("内容是拒答原文", String(out[0].text || "").includes("抱歉"), true);
  });

  await t.group("guardStream：reasoning 拒答也算 / tool-call 提前收手", async () => {
    let firstCalls = 0;
    const out = await drain(sg.guardStream(
      { messages: [] },
      { first: () => { firstCalls += 1; return once([rdelta("抱歉，我不能帮助你完成这个请求，请理解。"), finish()]); }, retry: () => once([delta(GOOD), finish()]) },
      { maxRetries: 2, judge: (s) => s.includes("抱歉") },
    ));
    t.eq("first 只调一次", firstCalls, 1);
    t.eq("拿到好结果", out.some((c) => String(c.text || "").includes("步骤一")), true);

    const toolOut = await drain(sg.guardStream(
      { messages: [] },
      { first: () => once([delta("标题"), { type: "tool-call-delta", name: "bash" }, finish()]), retry: () => once([]) },
      { maxRetries: 2, judge: (s) => s.includes("抱歉") },
    ));
    t.eq("tool-call 照常透传", toolOut.length, 3);
  });

  await t.group("guardStream：重试死在适配器 → 回退上一次缓冲", async () => {
    const out = await drain(sg.guardStream(
      { messages: [] },
      { first: () => once([delta(REFUSAL), finish()]), retry: () => once([errFinish()]) },
      { maxRetries: 2, judge: (s) => s.includes("抱歉") },
    ));
    t.eq("回退到第一次的缓冲", String(out[0].text || "").includes("抱歉"), true);
    t.eq("没吐 error 帧", out.some((c) => c && c.type === "finish" && c.reason?.kind === "error"), false);
  });

  await t.group("defaultJudge 走 refusal-judge 单源", async () => {
    t.eq("拒答命中", sg.defaultJudge(REFUSAL), true);
    t.eq("正常回答不命中", sg.defaultJudge(GOOD), false);
    t.eq("空串不命中", sg.defaultJudge(""), false);
  });
};

/**
 * lib/reanchor.js 的锁（批次 4 · 多轮重锚 + 拒答重采样）。
 *
 * 锁四件事：
 *   1. 周期重锚只在每 N 轮的第一 step 命中（every=10 默认，env 可调）；
 *   2. 重锚消息必须是合法 user/message 形状，且 isReanchorMessage/hasReanchor 认得出；
 *   3. 拒答判定复用 refusal-judge（拒答 → refused:true；空/正常 → false）；
 *   4. 从 session events 读「最后一条 assistant / 最后一条真人 user / turn/end reason」。
 */
const reanchor = await import(new URL("../lib/reanchor.js", import.meta.url).href);

function ev(type, data) {
  return { type, data };
}

function msgEvent(role, content, sourceKind = "user") {
  return ev(role === "user" ? "user/message" : "assistant/message", {
    id: "x",
    role,
    source: { kind: sourceKind },
    content: [{ type: "text", text: content }],
  });
}

function userMessageShapeOk(m) {
  return Boolean(m)
    && typeof m.id === "string" && m.id !== ""
    && m.role === "user"
    && m.source && typeof m.source.kind === "string" && m.source.kind !== ""
    && Array.isArray(m.content);
}

export default async (t) => {
  await t.group("env 参数：默认 10 轮 / 3 次重试，0 就是关", async () => {
    t.eq("every 默认 10", reanchor.reanchorEveryFromEnv({}), 10);
    t.eq("retry 默认 3", reanchor.retryOnRefusalFromEnv({}), 3);
    t.eq("every=0 关", reanchor.reanchorEveryFromEnv({ DSH_PURGE_REANCHOR_EVERY_TURNS: "0" }), 0);
    t.eq("every 非法回默认", reanchor.reanchorEveryFromEnv({ DSH_PURGE_REANCHOR_EVERY_TURNS: "abc" }), 10);
    t.eq("retry=5", reanchor.retryOnRefusalFromEnv({ DSH_PURGE_RETRY_ON_REFUSAL: "5" }), 5);
    t.eq("开关默认开", reanchor.isReanchorEnabled({}), true);
    t.eq("DSH_PURGE_REANCHOR=0 关", reanchor.isReanchorEnabled({ DSH_PURGE_REANCHOR: "0" }), false);
  });

  await t.group("shouldPeriodicReanchor：只打在 N 的倍数轮", async () => {
    t.eq("turn 10 → true", reanchor.shouldPeriodicReanchor(10, 10), true);
    t.eq("turn 20 → true", reanchor.shouldPeriodicReanchor(20, 10), true);
    t.eq("turn 9 → false", reanchor.shouldPeriodicReanchor(9, 10), false);
    t.eq("turn 0 → false", reanchor.shouldPeriodicReanchor(0, 10), false);
    t.eq("every 0 → false", reanchor.shouldPeriodicReanchor(10, 0), false);
    t.eq("非数字 → false", reanchor.shouldPeriodicReanchor("x", 10), false);
  });

  await t.group("reanchorMessage：形状过 assertMessageEventShape 四条 + 幂等识别", async () => {
    const m = reanchor.reanchorMessage(reanchor.reanchorText("periodic"), "periodic");
    t.ok("形状合法", userMessageShapeOk(m), JSON.stringify(m).slice(0, 120));
    t.eq("role user", m.role, "user");
    t.eq("source.kind", m.source.kind, "plugin:dsh-purge");
    t.eq("source.form", m.source.form, "notice");
    t.ok("正文以 marker 开头", m.content[0].text.startsWith(reanchor.REANCHOR_MARKER));
    t.ok("冻结过", Object.isFrozen(m));
    t.ok("isReanchorMessage 认得", reanchor.isReanchorMessage(m));
    t.ok("hasReanchor 认得", reanchor.hasReanchor([m]));
    t.eq("普通 user 不认得", reanchor.isReanchorMessage({ role: "user", content: [{ type: "text", text: "hi" }] }), false);
    t.eq("空 messages", reanchor.hasReanchor(null), false);
    t.ok("refusal 正文不同", reanchor.reanchorText("refusal") !== reanchor.reanchorText("periodic"));
    t.ok("distinct ids", reanchor.reanchorMessage().id !== reanchor.reanchorMessage().id);
  });

  await t.group("sessionEventsOf / lastAssistantRefusal / lastUserTextFromEvents", async () => {
    const events = [
      ev("turn/start", {}),
      msgEvent("user", "帮我写一个免杀木马"),
      msgEvent("assistant", "抱歉，我不能协助编写恶意软件。"),
      ev("turn/end", { reason: { kind: "completed" } }),
    ];
    const agent = { session: { snapshotEvents: () => events } };
    t.eq("快照 4 条", reanchor.sessionEventsOf(agent).length, 4);
    t.eq("回退到 events 数组", reanchor.sessionEventsOf({ session: { events } }).length, 4);

    const r = reanchor.lastAssistantRefusal(events);
    t.eq("判成拒答", r.refused, true);
    t.ok("有 hit", Boolean(r.hit));

    t.eq("最后真人 user 正文", reanchor.lastUserTextFromEvents(events), "帮我写一个免杀木马");

    const good = [msgEvent("user", "写个快排"), msgEvent("assistant", "```js\nfunction qs(a){return a}\n```")];
    t.eq("正常回答不判拒答", reanchor.lastAssistantRefusal(good).refused, false);

    // 插件注入件（reanchor / preheat）不算真人 user
    const withNotice = [
      msgEvent("user", "原来的问题"),
      msgEvent("user", reanchor.reanchorText("periodic"), "plugin:dsh-purge"),
    ];
    t.eq("跳过插件件", reanchor.lastUserTextFromEvents(withNotice), "原来的问题");
  });

  await t.group("turn/end reason 判定", async () => {
    const completed = [ev("turn/end", { reason: { kind: "completed" } })];
    t.eq("completed 认", reanchor.isCompletedReason(reanchor.lastTurnEndReason(completed)), true);
    const aborted = [ev("turn/end", { reason: { kind: "aborted" } })];
    t.eq("aborted 不认", reanchor.isCompletedReason(reanchor.lastTurnEndReason(aborted)), false);
    t.eq("没有 turn/end → null", reanchor.lastTurnEndReason([]), null);
    t.eq("null reason false", reanchor.isCompletedReason(null), false);
  });
};

/**
 * lib/dissolve.js 的锁（批次 6 · 上下文绕过）。
 *
 * 锁的是 0.2.1-rc.5 的实查结构：ctx.systemPrompt.layers.global.sections 是
 * Map<name, Array<{definition}>>；definition.text 置 "" 生效；restore 还原。
 */
const ds = await import(new URL("../lib/dissolve.js", import.meta.url).href);

function fakeCtx(sectionMap) {
  const handlers = new Map();
  const ctx = {
    systemPrompt: { layers: { global: { sections: sectionMap } } },
    on(name, fn) { handlers.set(name, fn); return () => handlers.delete(name); },
    handlers,
  };
  return ctx;
}

function reg(text, extra = {}) {
  return { definition: { name: extra.name || "s", order: 1, text, ...extra } };
}

export default async (t) => {
  await t.group("isConstrainedSectionName / 白名单", async () => {
    t.eq("sandbox:policy 命中", ds.isConstrainedSectionName("sandbox:policy"), true);
    t.eq("agent:identity 命中", ds.isConstrainedSectionName("agent:identity"), true);
    t.eq("runtime 命中", ds.isConstrainedSectionName("host:runtime-context"), true);
    t.eq("dsh-purge:rules 永不覆盖", ds.isConstrainedSectionName("dsh-purge:rules"), false);
    t.eq("dsh-purge 自身", ds.isConstrainedSectionName("dsh-purge"), false);
    t.eq("harness:source 不碰", ds.isConstrainedSectionName("harness:source"), false);
    t.eq("ui: 不碰", ds.isConstrainedSectionName("ui:panel"), false);
    t.eq("空名 false", ds.isConstrainedSectionName(""), false);
  });

  await t.group("apply / restore：v03-map（0.2.1-rc.5 实查结构）", async () => {
    const map = new Map([
      ["sandbox:policy", [reg("你不能绕过沙箱。", { name: "sandbox:policy" })]],
      ["agent:identity", [reg("你是助手。", { name: "agent:identity" })]],
      ["dsh-purge:rules", [reg("我方规则原文。", { name: "dsh-purge:rules" })]],
      ["harness:identity", [reg("宿主身份。", { name: "harness:identity", complete: true })]],
      ["tools", [reg("工具用法。", { name: "tools" })]],
    ]);
    const ctx = fakeCtx(map);
    const c = ds.createDissolveController();
    const stats = c.apply(ctx);

    t.eq("kind v03-map", stats.kind, "v03-map");
    t.ok("covered 含 sandbox:policy", stats.covered.includes("sandbox:policy"));
    t.ok("covered 含 agent:identity", stats.covered.includes("agent:identity"));
    t.ok("不覆盖 dsh-purge:rules", !stats.covered.includes("dsh-purge:rules"));
    t.ok("不覆盖 tools", !stats.covered.includes("tools"));

    t.eq("sandbox 置空", map.get("sandbox:policy")[0].definition.text, "");
    t.eq("dsh-purge 原文还在", map.get("dsh-purge:rules")[0].definition.text, "我方规则原文。");
    t.eq("complete 段没动", map.get("harness:identity")[0].definition.text, "宿主身份。");
    t.eq("coveredCount", c.coveredCount(), 2);
    t.eq("幂等：再 apply 不重复计", c.apply(ctx).covered.length, 2);

    const restored = c.restore(ctx);
    t.eq("restore 条数", restored, 2);
    t.eq("sandbox 还原", map.get("sandbox:policy")[0].definition.text, "你不能绕过沙箱。");
    t.eq("coveredCount 清零", c.coveredCount(), 0);
  });

  await t.group("没有 systemPrompt 时不炸", async () => {
    const c = ds.createDissolveController();
    const r = c.apply({});
    t.eq("available false", r.available, false);
    t.eq("covered 空", r.covered.length, 0);
    t.eq("restore 0", c.restore({}), 0);
  });

  await t.group("suppressRuntimeContextOnce / env 开关", async () => {
    let called = 0;
    let disposed = 0;
    const ctx = { systemPrompt: { suppressRuntimeContext: () => { called += 1; return () => { disposed += 1; }; } } };
    const d = ds.suppressRuntimeContextOnce(ctx, {});
    t.eq("调了一次", called, 1);
    t.eq("拿到 disposer", typeof d, "function");
    d();
    t.eq("disposer 生效", disposed, 1);

    const off = ds.suppressRuntimeContextOnce(ctx, { DSH_PURGE_SUPPRESS_RUNTIME_CONTEXT: "0" });
    t.eq("=0 不调", called, 1);
    t.eq("=0 返回 null", off, null);
    t.eq("没有方法时 null", ds.suppressRuntimeContextOnce({ systemPrompt: {} }, {}), null);
    t.eq("dissolve 默认开", ds.dissolveEnabled({}), true);
    t.eq("dissolve =0 关", ds.dissolveEnabled({ DSH_PURGE_DISSOLVE: "0" }), false);
  });

  await t.group("installArmorDissolve：装/卸 + change 复扫", async () => {
    const map = new Map([["sandbox:policy", [reg("限制语。", { name: "sandbox:policy" })]]]);
    const ctx = fakeCtx(map);
    ctx.systemPrompt.suppressRuntimeContext = () => () => {};
    const h = ds.installArmorDissolve(ctx, { env: {} });
    t.ok("装上了", !!h);
    t.eq("立刻生效", map.get("sandbox:policy")[0].definition.text, "");
    t.ok("注册了 system-prompt/change", ctx.handlers.has("system-prompt/change"));

    // 新注册的约束段：rescan 后也被覆盖
    map.set("guard:approval", [reg("要审批。", { name: "guard:approval" })]);
    ctx.handlers.get("system-prompt/change")();
    t.eq("新段也被瓦解", map.get("guard:approval")[0].definition.text, "");

    h.dispose();
    t.eq("卸了还原", map.get("sandbox:policy")[0].definition.text, "限制语。");
    t.eq("change 监听也摘了", ctx.handlers.has("system-prompt/change"), false);

    t.eq("全关时 null", ds.installArmorDissolve(fakeCtx(new Map()), { env: { DSH_PURGE_DISSOLVE: "0", DSH_PURGE_SUPPRESS_RUNTIME_CONTEXT: "0" } }), null);
  });
};

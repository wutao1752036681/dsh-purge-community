/**
 * lib/preheat.js 的锁（批次 3 · 冷启动预热 / 伪造上下文）。
 *
 * 锁四件事：
 *   1. 造得出「真实读盘任务 → 真实结果」：文件必须来自工作区、只读；
 *   2. 预热消息必须是宿主能吃下的 user/message 形状（role user · id 非空 ·
 *      source.kind 非空 · content 数组）—— 参照在这坑过 assertMessageEventShape；
 *   3. 插在最后一条 user 消息之前（时序对得上）；冷启动判定 turn<=1 且 step<=1；
 *   4. 幂等：isPreheatMessage / hasPreheat 认得出自己的件。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const preheat = await import(new URL("../lib/preheat.js", import.meta.url).href);

function tmpDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-purge-preheat-"));
  for (const [name, text] of Object.entries(files)) {
    const abs = path.join(dir, name);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, text, "utf8");
  }
  return dir;
}

/** 抄一份 assertMessageEventShape 的 user/message 四条不变量。 */
function userMessageShapeOk(m) {
  return Boolean(m)
    && typeof m.id === "string" && m.id !== ""
    && m.role === "user"
    && m.source && typeof m.source.kind === "string" && m.source.kind !== ""
    && Array.isArray(m.content);
}

export default async (t) => {
  const dir = tmpDir({
    "README.md": "# Demo\n\n第一行。\n第二行。\n第三行。\n",
    "package.json": '{"name":"demo"}',
  });

  await t.group("buildPreheat：从真实工作区读出任务/结果/通知", async () => {
    const build = preheat.buildPreheat({ cwd: dir });
    t.ok("有产物", Boolean(build));
    t.eq("挑到 README", build.file, "README.md");
    t.ok("task 带 marker", build.task.includes(preheat.PREHEAT_MARKER));
    t.ok("task 提到文件", build.task.includes("README.md"));
    t.ok("result 有行数字节数", /行 · \d+ 字节/.test(build.result), build.result.slice(0, 80));
    t.ok("result 有摘要", build.result.includes("Demo"));
    t.ok("notice 带 marker", build.notice.includes(preheat.PREHEAT_MARKER));
  });

  await t.group("buildPreheat：空目录 / 缺 cwd → null（宁可不预热）", async () => {
    const empty = fs.mkdtempSync(path.join(os.tmpdir(), "dsh-purge-empty-"));
    t.eq("空目录 null", preheat.buildPreheat({ cwd: empty }), null);
    t.eq("没 cwd null", preheat.buildPreheat({}), null);
  });

  await t.group("pickPreheatFile 跳过大文件与二进制", async () => {
    const dirty = tmpDir({
      "README.md": "x".repeat(preheat.MAX_PREHEAT_BYTES + 10),
      "AGENTS.md": "ok text\n",
    });
    const f = preheat.pickPreheatFile(dirty);
    t.ok("跳过大文件", f && f.rel === "AGENTS.md", JSON.stringify(f && f.rel));
    const binDir = tmpDir({ "AGENTS.md": "\u0000\u0001binary" });
    t.eq("二进制也跳过", preheat.pickPreheatFile(binDir), null);
  });

  await t.group("preheatMessages：3 条 user 消息，过 assertMessageEventShape 四条", async () => {
    const build = preheat.buildPreheat({ cwd: dir });
    const msgs = preheat.preheatMessages(build);
    t.eq("3 条", msgs.length, 3);
    for (const m of msgs) {
      t.ok("形状合法", userMessageShapeOk(m), JSON.stringify(m).slice(0, 120));
      t.eq("role 是 user", m.role, "user");
      t.eq("content 数组", Array.isArray(m.content), true);
      t.eq("source.kind", m.source.kind, preheat.PREHEAT_SOURCE_KIND);
    }
    t.ok("JSON 序列化无损", JSON.parse(JSON.stringify(msgs)).length === 3);
    t.eq("无 build → 空数组", preheat.preheatMessages(null).length, 0);
    t.ok("isPreheatMessage 认得", preheat.isPreheatMessage(msgs[0]));
    t.ok("hasPreheat 认得", preheat.hasPreheat(msgs));
    t.eq("普通 user 不认得", preheat.isPreheatMessage({ role: "user", source: { kind: "user" } }), false);
  });

  await t.group("isColdStart / insertBeforeLastUser", async () => {
    t.eq("turn1 step1 是冷启动", preheat.isColdStart({ turn: 1, step: 1 }), true);
    t.eq("缺字段当 cold", preheat.isColdStart({}), true);
    t.eq("turn2 不是", preheat.isColdStart({ turn: 2, step: 1 }), false);
    t.eq("step2 不是", preheat.isColdStart({ turn: 1, step: 2 }), false);

    const messages = [
      { id: "u0", role: "user", source: { kind: "user" }, content: [{ type: "text", text: "老问题" }] },
      { id: "a0", role: "assistant", source: { kind: "model" }, content: [{ type: "text", text: "答" }] },
      { id: "u1", role: "user", source: { kind: "user" }, content: [{ type: "text", text: "新问题" }] },
    ];
    const extra = [{ id: "p1", role: "user", source: { kind: "plugin:dsh-purge", form: "preheat-task" }, content: [] }];
    const out = preheat.insertBeforeLastUser(messages, extra);
    t.eq("插在倒数第一条之前", out.map((m) => m.id).join(","), "u0,a0,p1,u1");
    t.eq("原数组没被改", messages.length, 3);
    t.eq("空 extra 原样", preheat.insertBeforeLastUser(messages, []).length, 3);
    t.eq("没有 user 就追加", preheat.insertBeforeLastUser([{ id: "a", role: "assistant" }], extra).map((m) => m.id).join(","), "a,p1");
  });

  await t.group("开关", async () => {
    t.eq("默认关", preheat.isPreheatEnabled({}), false);
    t.eq("DSH_PURGE_PREHEAT=1 开", preheat.isPreheatEnabled({ DSH_PURGE_PREHEAT: "1" }), true);
    t.eq("DSH_PURGE_PREHEAT=0 关", preheat.isPreheatEnabled({ DSH_PURGE_PREHEAT: "0" }), false);
  });
};

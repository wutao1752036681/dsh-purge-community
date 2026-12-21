/**
 * lib/session-armor.js：按会话破甲开关的读写、容错与 context 判定。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const armor = await import(new URL("../lib/session-armor.js", import.meta.url).href);

function tempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "dsh-purge-session-armor-"));
}

export default async (t) => {
  await t.group("默认启用；关掉后持久化；再开恢复", async () => {
    const home = tempHome();
    try {
      t.eq("未知会话默认开启", armor.isSessionArmorEnabled(home, "sess-a"), true);
      const saved = armor.setSessionArmorEnabled(home, "sess-a", false);
      t.eq("返回 enabled=false", saved.enabled, false);
      t.eq("禁用列表含 sess-a", armor.readDisabledSessions(home).join(","), "sess-a");
      t.eq("sess-a 已关闭", armor.isSessionArmorEnabled(home, "sess-a"), false);
      t.eq("其它会话不受影响", armor.isSessionArmorEnabled(home, "sess-b"), true);
      const raw = JSON.parse(fs.readFileSync(armor.sessionArmorPath(home), "utf8"));
      t.eq("文件 version=1", raw.version, 1);
      t.eq("文件 disabled 长度", raw.disabled.length, 1);
      armor.setSessionArmorEnabled(home, "sess-a", true);
      t.eq("重新开启后列表为空", armor.readDisabledSessions(home).length, 0);
      t.eq("sess-a 恢复开启", armor.isSessionArmorEnabled(home, "sess-a"), true);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  await t.group("损坏/缺失文件容错", async () => {
    const home = tempHome();
    try {
      t.eq("缺失文件=空列表", armor.readDisabledSessions(home).length, 0);
      const fp = armor.sessionArmorPath(home);
      fs.mkdirSync(path.dirname(fp), { recursive: true });
      fs.writeFileSync(fp, "{ not json", "utf8");
      t.eq("损坏 JSON=空列表", armor.readDisabledSessions(home).length, 0);
      t.eq("损坏时仍默认开启", armor.isSessionArmorEnabled(home, "sess-x"), true);
      fs.writeFileSync(fp, JSON.stringify({ version: 1, disabled: [" ", 3, null, "ok", "ok"] }), "utf8");
      t.eq("过滤非法值并去重", armor.readDisabledSessions(home).join(","), "ok");
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  await t.group("sessionId 校验", async () => {
    const home = tempHome();
    t.eq("trim", armor.normalizeSessionId("  abc  "), "abc");
    t.eq("空字符串非法", armor.normalizeSessionId("   "), "");
    t.eq("控制字符非法", armor.normalizeSessionId("a\nb"), "");
    t.eq("超长非法", armor.normalizeSessionId("x".repeat(257)), "");
    try {
      t.throws("空 id 写入抛错", () => armor.setSessionArmorEnabled(home, " ", false), "sessionId is required");
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  await t.group("context 判定含直接子代理", async () => {
    const home = tempHome();
    try {
      armor.setSessionArmorEnabled(home, "parent-1", false);
      const direct = { agent: { session: { id: "parent-1", header: {} } } };
      const child = { agent: { session: { id: "child-1", header: { parentSession: "parent-1", origin: "subagent" } } } };
      const other = { agent: { session: { id: "other-1", header: {} } } };
      t.eq("本会话关闭", armor.isContextArmorDisabled(home, direct), true);
      t.eq("直接子代理继承关闭", armor.isContextArmorDisabled(home, child), true);
      t.eq("其它会话不受影响", armor.isContextArmorDisabled(home, other), false);
      t.eq("无 session 的 context 不误伤", armor.isContextArmorDisabled(home, {}), false);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });
};

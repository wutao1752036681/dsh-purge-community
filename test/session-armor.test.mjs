/**
 * lib/session-armor.js：按会话破甲开关的读写、v1 隔离、损坏留档与 context 判定。
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const armor = await import(new URL("../lib/session-armor.js", import.meta.url).href);

function tempHome() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "dsh-purge-session-armor-"));
}

export default async (t) => {
  await t.group("默认启用；关掉后写 v2 并带来源；再开恢复", async () => {
    const home = tempHome();
    try {
      t.eq("未知会话默认开启", armor.isSessionArmorEnabled(home, "sess-a"), true);
      const saved = armor.setSessionArmorEnabled(home, "sess-a", false, { source: "test-toggle" });
      t.eq("返回 enabled=false", saved.enabled, false);
      t.eq("禁用列表含 sess-a", armor.readDisabledSessions(home).join(","), "sess-a");
      t.eq("sess-a 已关闭", armor.isSessionArmorEnabled(home, "sess-a"), false);
      t.eq("其它会话不受影响", armor.isSessionArmorEnabled(home, "sess-b"), true);
      const raw = JSON.parse(fs.readFileSync(armor.sessionArmorPath(home), "utf8"));
      t.eq("文件 version=2", raw.version, 2);
      t.eq("文件 owner 固定", raw.owner, armor.SESSION_ARMOR_OWNER);
      t.eq("文件 disabled 长度", raw.disabled.length, 1);
      t.eq("entries 记录来源", raw.entries[0].source, "test-toggle");
      t.eq("entries 记录时间", typeof raw.entries[0].disabledAt, "string");
      armor.setSessionArmorEnabled(home, "sess-a", true);
      t.eq("重新开启后列表为空", armor.readDisabledSessions(home).length, 0);
      t.eq("重新开启后 entries 为空", JSON.parse(fs.readFileSync(armor.sessionArmorPath(home), "utf8")).entries.length, 0);
      t.eq("sess-a 恢复开启", armor.isSessionArmorEnabled(home, "sess-a"), true);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  await t.group("旧 v1 裸列表不可信：默认开启、原文件留档、原 id 进隔离清单", async () => {
    const home = tempHome();
    try {
      const fp = armor.sessionArmorPath(home);
      fs.mkdirSync(path.dirname(fp), { recursive: true });
      const legacyText = JSON.stringify({ version: 1, disabled: ["victim-a", "victim-b"] });
      fs.writeFileSync(fp, legacyText, "utf8");
      t.eq("v1 不再禁用会话", armor.isSessionArmorEnabled(home, "victim-a"), true);
      t.eq("v1 context 不再短路", armor.isContextArmorDisabled(home, { agent: { session: { id: "victim-a", header: {} } } }), false);
      const inspected = armor.inspectSessionArmorState(home);
      t.eq("诊断显示 active 为空", inspected.active.length, 0);
      t.eq("诊断保留 legacy 项", inspected.quarantined.join(","), "victim-a,victim-b");
      const saved = armor.setSessionArmorEnabled(home, "victim-c", false, { source: "test-v2" });
      t.eq("首次写入返回隔离数量", saved.quarantinedCount, 2);
      const raw = JSON.parse(fs.readFileSync(fp, "utf8"));
      t.eq("只激活新 v2 的明确项", raw.disabled.join(","), "victim-c");
      t.eq("migration.fromVersion=1", raw.migration.fromVersion, 1);
      t.eq("migration 保留旧 id", raw.migration.quarantined.join(","), "victim-a,victim-b");
      t.eq("原文件被归档", fs.readFileSync(raw.migration.quarantinedFile, "utf8"), legacyText);
      t.eq("迁移后旧项仍开启", armor.isSessionArmorEnabled(home, "victim-a"), true);
    } finally {
      fs.rmSync(home, { recursive: true, force: true });
    }
  });

  await t.group("损坏/未知格式 fail-open，写入前保留原件", async () => {
    const home = tempHome();
    try {
      t.eq("缺失文件=空列表", armor.readDisabledSessions(home).length, 0);
      const fp = armor.sessionArmorPath(home);
      fs.mkdirSync(path.dirname(fp), { recursive: true });
      fs.writeFileSync(fp, "{ not json", "utf8");
      t.eq("损坏 JSON=空列表", armor.readDisabledSessions(home).length, 0);
      t.eq("损坏时仍默认开启", armor.isSessionArmorEnabled(home, "sess-x"), true);
      armor.setSessionArmorEnabled(home, "sess-x", false, { source: "test-repair" });
      const repaired = JSON.parse(fs.readFileSync(fp, "utf8"));
      t.eq("损坏原因入档", repaired.migration.reason, "invalid-json");
      t.eq("损坏原件被保全", fs.readFileSync(repaired.migration.quarantinedFile, "utf8"), "{ not json");
      t.eq("损坏后新禁用生效", armor.isSessionArmorEnabled(home, "sess-x"), false);
      fs.writeFileSync(fp, JSON.stringify({ version: 2, owner: "someone-else", disabled: ["forged"] }), "utf8");
      t.eq("缺正确 owner 的 v2 不可信", armor.isSessionArmorEnabled(home, "forged"), true);
      fs.writeFileSync(fp, JSON.stringify({ version: 99, disabled: ["future"] }), "utf8");
      t.eq("未知版本不可信", armor.isSessionArmorEnabled(home, "future"), true);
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
      armor.setSessionArmorEnabled(home, "parent-1", false, { source: "test-context" });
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

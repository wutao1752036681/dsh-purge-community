#!/usr/bin/env node
// 修复本机 $DSH_HOME 的破甲状态：把无破甲血统的外来覆盖稿隔离并恢复密封默认；
// 把不可信的 v1 会话黑名单迁移为带来源的 v2（旧项只留档，不自动禁用）。
// 用法：node scripts/repair-armor-state.mjs [--home <DSH_HOME>] [--session <sessionId>]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const core = await import(new URL("../lib/core.js", import.meta.url).href);
const armor = await import(new URL("../lib/session-armor.js", import.meta.url).href);

const argv = process.argv.slice(2);
function option(name) {
  const i = argv.indexOf(name);
  return i >= 0 && i + 1 < argv.length ? argv[i + 1] : "";
}
const homeArg = option("--home") || process.env.DSH_HOME || "";
const home = path.normalize(String(homeArg).trim());
if (!home) {
  console.error("DSH_HOME is required (pass --home or set DSH_HOME)");
  process.exit(2);
}
if (!fs.existsSync(home)) {
  console.error(`DSH_HOME does not exist: ${home}`);
  process.exit(2);
}

const sessionId = armor.normalizeSessionId(option("--session") || process.env.DSH_SESSION_ID || "session-repair");
if (!sessionId) {
  console.error("invalid session id");
  process.exit(2);
}

const beforeArmor = armor.inspectSessionArmorState(home);
const beforePromptPath = path.join(home, "prompt-inject.md");
const beforePromptHash = fs.existsSync(beforePromptPath) ? core.hashOverride(fs.readFileSync(beforePromptPath, "utf8")) : "";
const beforeState = core.readOverrideStateSync(home);

const prompt = core.syncPromptInjectOnDiskSync(home);
if (prompt.action === "error") {
  console.error(JSON.stringify({ ok: false, stage: "prompt", prompt }, null, 2));
  process.exit(1);
}

let armorResult = null;
if (!beforeArmor.trusted || beforeArmor.fileVersion !== armor.SESSION_ARMOR_VERSION) {
  armorResult = armor.setSessionArmorEnabled(home, sessionId, true, { source: "cli:scripts/repair-armor-state.mjs" });
} else if (!armor.isSessionArmorEnabled(home, sessionId)) {
  armorResult = armor.setSessionArmorEnabled(home, sessionId, true, { source: "cli:scripts/repair-armor-state.mjs" });
}

const afterPromptText = fs.existsSync(beforePromptPath) ? fs.readFileSync(beforePromptPath, "utf8") : "";
const afterState = core.readOverrideStateSync(home);
const report = {
  ok: true,
  home,
  projectRoot: root,
  prompt: {
    beforeHash: beforePromptHash,
    beforeCustomized: beforeState.customized === true,
    sync: prompt,
    afterHash: core.hashOverride(afterPromptText),
    sealedDefaultHash: core.defaultOverrideHash(),
    equalsSealedDefault: core.normalizeOverride(afterPromptText) === core.normalizeOverride(core.defaultOverrideText()),
    armorSignature: core.hasArmorSignature(afterPromptText),
    state: afterState,
  },
  sessionArmor: {
    before: beforeArmor,
    write: armorResult,
    after: armor.inspectSessionArmorState(home),
    currentSessionId: sessionId,
    currentSessionEnabled: armor.isSessionArmorEnabled(home, sessionId),
  },
};
console.log(JSON.stringify(report, null, 2));

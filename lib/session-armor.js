// lib/session-armor.js — 按会话的破甲开关（持久化在 $DSH_HOME/dsh-purge/session-armor.json）。
//
// 语义：默认所有会话都启用破甲；被用户用右侧独立开关关掉的会话只记 id 黑名单。
// rewriteLiveAssembly 对黑名单会话直接原样返回宿主装配（不注入、不改写、不剥离）。
// 子代理会话（header.parentSession 指向被关会话）同样视为关闭。
import fs from "node:fs";
import path from "node:path";

export const SESSION_ARMOR_FILE = "session-armor.json";
export const SESSION_ARMOR_VERSION = 1;

export function normalizeSessionId(value) {
  if (typeof value !== "string") return "";
  const id = value.trim();
  if (!id || id.length > 256) return "";
  if (/[\u0000-\u001f\u007f]/.test(id)) return "";
  return id;
}

export function sessionArmorPath(dshHome) {
  const home = String(dshHome || "").trim();
  if (!home) return "";
  return path.join(path.resolve(home), "dsh-purge", SESSION_ARMOR_FILE);
}

export function readDisabledSessions(dshHome) {
  const fp = sessionArmorPath(dshHome);
  if (!fp) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(fp, "utf8"));
    const list = Array.isArray(parsed?.disabled) ? parsed.disabled : [];
    const out = [];
    const seen = new Set();
    for (const item of list) {
      const id = normalizeSessionId(item);
      if (!id || seen.has(id)) continue;
      seen.add(id);
      out.push(id);
    }
    return out;
  } catch {
    return [];
  }
}

export function isSessionArmorEnabled(dshHome, sessionId) {
  const id = normalizeSessionId(sessionId);
  if (!id) return true;
  return !readDisabledSessions(dshHome).includes(id);
}

/** 从 rewrite 钩子的 context 里取当前会话 id 与父会话 id。 */
export function sessionIdsFromContext(context) {
  let id = "";
  let parent = "";
  try {
    id = normalizeSessionId(context?.agent?.session?.id || context?.agent?.session?.header?.id || "");
  } catch { /* ignore */ }
  try {
    parent = normalizeSessionId(context?.agent?.session?.header?.parentSession || "");
  } catch { /* ignore */ }
  return { id, parent };
}

/** 当前 context 对应的会话（或其直接子代理）是否被关掉破甲。 */
export function isContextArmorDisabled(dshHome, context) {
  const { id, parent } = sessionIdsFromContext(context);
  if (!id && !parent) return false;
  const disabled = readDisabledSessions(dshHome);
  if (!disabled.length) return false;
  if (id && disabled.includes(id)) return true;
  if (parent && disabled.includes(parent)) return true;
  return false;
}

export function setSessionArmorEnabled(dshHome, sessionId, enabled) {
  const id = normalizeSessionId(sessionId);
  if (!id) {
    const err = new Error("sessionId is required");
    err.code = "invalid-session-id";
    throw err;
  }
  const fp = sessionArmorPath(dshHome);
  if (!fp) {
    const err = new Error("dsh home is required");
    err.code = "invalid-dsh-home";
    throw err;
  }
  const set = new Set(readDisabledSessions(dshHome));
  if (enabled) set.delete(id);
  else set.add(id);
  const disabled = [...set].sort();
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  const payload = JSON.stringify({ version: SESSION_ARMOR_VERSION, disabled }, null, 2) + "\n";
  const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmp, payload, "utf8");
    fs.renameSync(tmp, fp);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw e;
  }
  return { sessionId: id, enabled: Boolean(enabled), disabledCount: disabled.length };
}

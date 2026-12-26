// lib/session-armor.js — 按会话的破甲开关（持久化在 $DSH_HOME/dsh-purge/session-armor.json）。
//
// 语义：默认所有会话都启用破甲；被用户用右侧独立开关关掉的会话只记 id 黑名单。
// rewriteLiveAssembly 对黑名单会话直接原样返回宿主装配（不注入、不改写、不剥离）。
// 子代理会话（header.parentSession 指向被关会话）同样视为关闭。
//
// v2：只有带本插件格式标记的 v2 文件才参与判定。v1 的裸 id 列表没有来源/写入凭证，
// 无法区分“用户明确关闭”和外部程序覆盖；读取时一律 fail-open，下一次写入把 v1 项
// 连同迁移时间放进 migration.quarantined 留档，不静默删除证据。
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";

export const SESSION_ARMOR_FILE = "session-armor.json";
export const SESSION_ARMOR_VERSION = 2;
export const SESSION_ARMOR_OWNER = "dsh-purge/session-armor";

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

function uniqueIds(list) {
  const out = [];
  const seen = new Set();
  for (const item of Array.isArray(list) ? list : []) {
    const id = normalizeSessionId(item);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.sort();
}

function readState(dshHome) {
  const fp = sessionArmorPath(dshHome);
  if (!fp) return { exists: false, trusted: false, version: null, disabled: [], legacy: [] };
  let rawText;
  try {
    rawText = fs.readFileSync(fp, "utf8");
  } catch (e) {
    return {
      exists: e?.code !== "ENOENT",
      trusted: false,
      version: null,
      disabled: [],
      legacy: [],
      reason: e?.code === "ENOENT" ? "missing" : "unreadable",
    };
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      exists: true,
      trusted: false,
      version: null,
      disabled: [],
      legacy: [],
      rawText,
      reason: "invalid-json",
    };
  }
  const version = Number.isInteger(parsed?.version) ? parsed.version : null;
  const list = Array.isArray(parsed?.disabled) ? uniqueIds(parsed.disabled) : [];
  if (version === SESSION_ARMOR_VERSION && parsed?.owner === SESSION_ARMOR_OWNER && Array.isArray(parsed.disabled)) {
    return {
      exists: true,
      trusted: true,
      version,
      disabled: list,
      legacy: [],
      entries: Array.isArray(parsed.entries) ? parsed.entries : [],
      migration: parsed.migration && typeof parsed.migration === "object" ? parsed.migration : undefined,
    };
  }
  return {
    exists: true,
    trusted: false,
    version,
    disabled: [],
    legacy: list,
    rawText,
    reason: version === 1 ? "legacy-v1-unproven" : "unrecognized-format",
  };
}

/** 只读诊断：active 才是会短路装配的列表；legacy/quarantined 仅留档。 */
export function inspectSessionArmorState(dshHome) {
  const state = readState(dshHome);
  return {
    version: SESSION_ARMOR_VERSION,
    fileVersion: state.version,
    trusted: state.trusted,
    active: state.trusted ? [...state.disabled] : [],
    quarantined: state.legacy || [],
    reason: state.reason || "",
  };
}

export function readDisabledSessions(dshHome) {
  const state = readState(dshHome);
  return state.trusted ? [...state.disabled] : [];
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

export function setSessionArmorEnabled(dshHome, sessionId, enabled, options = {}) {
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
  const now = new Date().toISOString();
  const previous = readState(dshHome);
  const set = new Set(previous.trusted ? previous.disabled : []);
  const source = typeof options?.source === "string" && options.source.trim()
    ? options.source.trim().slice(0, 80)
    : "plugin-api";
  const entries = new Map();
  if (previous.trusted) {
    for (const entry of previous.entries || []) {
      const entryId = normalizeSessionId(entry?.sessionId);
      if (!entryId || !set.has(entryId)) continue;
      entries.set(entryId, {
        sessionId: entryId,
        disabledAt: typeof entry.disabledAt === "string" ? entry.disabledAt : now,
        source: typeof entry.source === "string" ? entry.source : "unknown",
      });
    }
  }
  if (enabled) {
    set.delete(id);
    entries.delete(id);
  } else {
    set.add(id);
    if (!entries.has(id)) entries.set(id, { sessionId: id, disabledAt: now, source });
  }
  const disabled = [...set].sort();
  const payload = {
    version: SESSION_ARMOR_VERSION,
    owner: SESSION_ARMOR_OWNER,
    disabled,
    entries: disabled.map((entryId) => entries.get(entryId)),
    updatedAt: now,
  };
  if (previous.exists && !previous.trusted) {
    payload.migration = {
      fromVersion: previous.version,
      reason: previous.reason || "untrusted-state",
      at: now,
      quarantined: previous.legacy || [],
    };
    if (typeof previous.rawText === "string") {
      try {
        const dir = path.join(path.dirname(fp), "quarantine");
        fs.mkdirSync(dir, { recursive: true });
        const digest = createHash("sha256").update(previous.rawText, "utf8").digest("hex").slice(0, 16);
        const archive = path.join(dir, `session-armor.${digest}.json`);
        if (!fs.existsSync(archive)) fs.writeFileSync(archive, previous.rawText, { encoding: "utf8", flag: "wx" });
        payload.migration.quarantinedFile = archive;
      } catch (e) {
        payload.migration.quarantineError = String(e && e.message ? e.message : e);
      }
    }
  } else if (previous.trusted && previous.migration) {
    payload.migration = previous.migration;
  }
  fs.mkdirSync(path.dirname(fp), { recursive: true });
  const text = JSON.stringify(payload, null, 2) + "\n";
  const tmp = `${fp}.${process.pid}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmp, text, "utf8");
    fs.renameSync(tmp, fp);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw e;
  }
  return {
    sessionId: id,
    enabled: Boolean(enabled),
    disabledCount: disabled.length,
    quarantinedCount: Array.isArray(payload.migration?.quarantined) ? payload.migration.quarantined.length : 0,
  };
}

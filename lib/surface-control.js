// lib/surface.js — 用户控制的 surface 控制面。
//
// dsh-purge 只负责「读观测 + 按用户策略执行」：每轮 assemble 之后、发给模型之前，
// 根据 $DSH_HOME/dsh-purge/surface-policy.json 决定哪些插件的东西留在这一轮的 payload 里：
//   - 工具 schema（request header 的 tools 数组）—— 按名字（通配符）匹配；
//   - system 文本段（sections）—— 按 section 名匹配（宿主的工具说明段名形如 tool:<tool>，
//     cua 的指南段名是 computer-use:dsh-cua）。
// 默认全关：enabled:false / 未列出的插件 keep / owner 不明的原样保留 → 不改任何东西。
// 本模块不写任何插件目录、不改注册表；关掉开关即恢复原样。纯文件 + 纯函数，无宿主依赖。

import fs from "node:fs";
import path from "node:path";

export const SURFACE_MODES = ["keep", "schema-only", "text-only", "lazy", "hidden"];

export function surfaceDir(dshHome) {
  return path.join(String(dshHome || ""), "dsh-purge");
}
export function policyPath(dshHome) { return path.join(surfaceDir(dshHome), "surface-policy.json"); }
export function catalogPath(dshHome) { return path.join(surfaceDir(dshHome), "surface-catalog.json"); }
export function lastPath(dshHome) { return path.join(surfaceDir(dshHome), "surface-last.json"); }
export function tracePath(dshHome) { return path.join(surfaceDir(dshHome), "surface-trace.log"); }

export function defaultPolicy() {
  return { version: 1, enabled: false, maxVisibleTools: 20, scopes: {}, plugins: {} };
}

export function readPolicy(dshHome) {
  try {
    const p = JSON.parse(fs.readFileSync(policyPath(dshHome), "utf8"));
    if (!p || typeof p !== "object" || Array.isArray(p)) return defaultPolicy();
    return {
      ...defaultPolicy(),
      ...p,
      scopes: p.scopes && typeof p.scopes === "object" && !Array.isArray(p.scopes) ? p.scopes : {},
      plugins: p.plugins && typeof p.plugins === "object" && !Array.isArray(p.plugins) ? p.plugins : {},
    };
  } catch {
    return defaultPolicy();
  }
}

export function writePolicy(dshHome, policy) {
  fs.mkdirSync(surfaceDir(dshHome), { recursive: true });
  fs.writeFileSync(policyPath(dshHome), JSON.stringify(policy, null, 2) + "\n", "utf8");
  return policy;
}

function globToRe(pattern) {
  const esc = String(pattern).replace(/[.+^${}()|[\]\\?]/g, "\\$&").replace(/\*/g, ".*");
  return new RegExp("^" + esc + "$");
}

/** patterns 里任一通配符命中 name（支持 '*'）。 */
export function matchesAny(patterns, name) {
  if (!Array.isArray(patterns)) return false;
  for (const p of patterns) {
    try { if (globToRe(p).test(String(name))) return true; } catch { /* 坏模式跳过 */ }
  }
  return false;
}

// ---- 当轮上下文（供 scope 匹配）------------------------------------------------
// 宿主的 assemble 阶段拿不到「本轮用户说了什么」的稳定入口；由 index.js 在
// agent/pre-step 的 decision.messages 上取最后一条 user 文本喂进来。
let lastUserText = "";
export function noteUserText(text) { lastUserText = String(text == null ? "" : text).slice(0, 4000); }
export function peekUserText() { return lastUserText; }
export function resetContext() { lastUserText = ""; }

/** 单个 scope 是否命中：always / preset / commands（/xxx 开头或独立词）/ keywords（正则，忽略大小写）。 */
export function scopeHit(match, info) {
  const m = match || {};
  if (m.always === true) return true;
  const preset = String((info && info.preset) || "");
  if (preset && m.preset) {
    const list = Array.isArray(m.preset) ? m.preset : [m.preset];
    if (list.some((p) => p === preset)) return true;
  }
  const text = String((info && info.userText) || "");
  if (text && m.commands) {
    const list = Array.isArray(m.commands) ? m.commands : [m.commands];
    for (const c of list) {
      try {
        const esc = String(c).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        if (new RegExp("(^|\\s)" + esc + "(\\s|$|:|：)").test(text)) return true;
      } catch { /* skip */ }
    }
  }
  if (text && m.keywords) {
    const list = Array.isArray(m.keywords) ? m.keywords : [m.keywords];
    for (const k of list) {
      try { if (new RegExp(String(k), "i").test(text)) return true; } catch { /* skip */ }
    }
  }
  return false;
}

export function activeScopes(policy, info) {
  const out = [];
  for (const [name, def] of Object.entries((policy && policy.scopes) || {})) {
    if (scopeHit(def && def.match, info)) out.push(name);
  }
  return out;
}

/** 一个插件条目在给定 active scope 下的动作。 */
export function pluginAction(entry, activeSet) {
  const e = entry && typeof entry === "object" ? entry : {};
  const mode = SURFACE_MODES.includes(e.mode) ? e.mode : "keep";
  let dropSections = false;
  let dropTools = false;
  let reason = "keep";
  if (mode === "schema-only") { dropSections = true; reason = "text removed (schema kept)"; }
  else if (mode === "text-only") { dropTools = true; reason = "tools removed (text kept)"; }
  else if (mode === "hidden") { dropSections = true; dropTools = true; reason = "hidden"; }
  else if (mode === "lazy") {
    const sc = Array.isArray(e.scopes) ? e.scopes : [];
    const on = sc.some((s) => activeSet && activeSet.has(s));
    if (!on) { dropSections = true; dropTools = true; reason = "lazy; scope [" + sc.join("|") + "] not active"; }
    else reason = "lazy; scope [" + sc.join("|") + "] active";
  }
  return { mode, dropSections, dropTools, reason };
}

/** 从 entries（[[id, entry], ...]）里找出匹配 name 的条目；具体插件优先，通配 "*" 兜底。 */
function decide(entries, kind, name, activeSet) {
  for (const [id, entry] of entries) {
    if (id === "*") continue;
    if (entry && matchesAny(entry[kind], name)) return { id, ...pluginAction(entry, activeSet) };
  }
  for (const [id, entry] of entries) {
    if (id !== "*") continue;
    if (entry && matchesAny(entry[kind], name)) return { id, ...pluginAction(entry, activeSet) };
  }
  return null;
}

// ---- system 文本里的模块标记 ---------------------------------------------------
//   <!--@@module:inventory@@-->  ……  <!--@@end@@-->
// 只有对应 scope 命中时模块才保留。没有标记的正文原样保留（fail-open）。
const MODULE_RE = /<!--@@module:([\w-]+)@@-->([\s\S]*?)<!--@@end@@-->\r?\n?/g;

export function filterModules(text, activeSet) {
  if (typeof text !== "string" || !text.includes("<!--@@module:")) return text;
  const out = text.replace(MODULE_RE, (_m, name, body) => ((activeSet && activeSet.has(name)) ? body : ""));
  return out.replace(/\n{3,}/g, "\n\n");
}

// ---- 观测 / 记录 ----------------------------------------------------------------
let lastCatalogSig = "";
let lastTraceSig = "";
let lastLastSig = "";

function sectionChars(s) {
  return typeof s?.text === "string" ? s.text.length : 0;
}

function writeIfChanged(sig, prev, file, content) {
  if (sig === prev) return prev;
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content, "utf8");
  } catch { /* 写盘失败不影响注入 */ }
  return sig;
}

export function buildCatalog(assembled, active, policyEnabled) {
  const sections = (assembled.sections || []).map((s) => ({ name: String(s?.name || ""), chars: sectionChars(s) }));
  const tools = (assembled.tools || []).map((t) => ({ name: String(t?.name || t?.function?.name || ""), chars: JSON.stringify(t || {}).length }));
  return { updatedAt: new Date().toISOString(), policyEnabled, activeScopes: active, sections, tools };
}

/**
 * 主入口：过滤这一轮要发给模型的 sections / tools。
 * @param {{sections: any[], tools?: any[]}} assembled
 * @param {{dshHome?: string, preset?: string}} opts
 * @returns 新的 assembled（不修改入参）
 */
export function filterAssembled(assembled, opts = {}) {
  if (!assembled || !Array.isArray(assembled.sections)) return assembled;
  const dshHome = String(opts.dshHome || "");
  if (!dshHome || process.env.DSH_PURGE_SURFACE === "0") return assembled;
  const policy = readPolicy(dshHome);
  const active = activeScopes(policy, { preset: opts.preset || "", userText: lastUserText });
  const activeSet = new Set(active);
  const sections = assembled.sections;
  const tools = Array.isArray(assembled.tools) ? assembled.tools : [];

  // 观测目录：无论策略开没开，都记下当前 assemble 里有哪些段/工具（供 surface list / preview 看）。
  try {
    const catalog = buildCatalog(assembled, active, policy.enabled === true);
    const sig = JSON.stringify(catalog.sections) + "|" + JSON.stringify(catalog.tools) + "|" + active.join(",") + "|" + policy.enabled;
    lastCatalogSig = writeIfChanged(sig, lastCatalogSig, catalogPath(dshHome), JSON.stringify(catalog, null, 2) + "\n");
  } catch { /* ignore */ }

  if (policy.enabled !== true) return assembled;

  const entries = Object.entries(policy.plugins || {});
  const droppedSections = [];
  const droppedTools = [];
  const notes = [];
  const outSections = [];
  for (const section of sections) {
    const name = String(section?.name || "");
    let next = section;
    if (name === "dsh-purge" && typeof section.text === "string") {
      const txt = filterModules(section.text, activeSet);
      if (txt !== section.text) next = { ...section, text: txt };
    }
    const d = decide(entries, "sections", name, activeSet);
    if (d && d.dropSections) { droppedSections.push(name + "(" + d.id + ":" + d.mode + ")"); continue; }
    outSections.push(next);
  }
  const outTools = [];
  for (const tool of tools) {
    const tname = String(tool?.name || tool?.function?.name || "");
    const d = decide(entries, "tools", tname, activeSet);
    if (d && d.dropTools) { droppedTools.push(tname + "(" + d.id + ":" + d.mode + ")"); continue; }
    outTools.push(tool);
  }
  const maxVisible = Number.isFinite(Number(policy.maxVisibleTools)) ? Number(policy.maxVisibleTools) : 20;
  if (outTools.length > maxVisible) notes.push("visibleTools=" + outTools.length + " exceeds maxVisibleTools=" + maxVisible + " (soft warning only)");

  const out = { ...assembled, sections: outSections, tools: outTools };
  try {
    const beforeChars = sections.reduce((n, s) => n + sectionChars(s), 0) + "|" + tools.length;
    const afterChars = outSections.reduce((n, s) => n + sectionChars(s), 0) + "|" + outTools.length;
    const summary = {
      at: new Date().toISOString(),
      enabled: true, activeScopes: active,
      before: { sections: sections.length, chars: sections.reduce((n, s) => n + sectionChars(s), 0), tools: tools.length },
      after: { sections: outSections.length, chars: outSections.reduce((n, s) => n + sectionChars(s), 0), tools: outTools.length },
      droppedSections, droppedTools, notes,
    };
    const sig = JSON.stringify([summary.activeScopes, summary.droppedSections, summary.droppedTools, summary.after]);
    if (sig !== lastLastSig) {
      lastLastSig = sig;
      fs.mkdirSync(surfaceDir(dshHome), { recursive: true });
      fs.writeFileSync(lastPath(dshHome), JSON.stringify(summary, null, 2) + "\n", "utf8");
    }
    if (sig !== lastTraceSig) {
      lastTraceSig = sig;
      fs.appendFileSync(tracePath(dshHome), JSON.stringify(summary) + "\n", "utf8");
    }
    void beforeChars; void afterChars;
  } catch { /* ignore */ }
  return out;
}

/** CLI 用：把一条 policy 变成「每个 scope 下每个插件会怎样」的可读文本。 */
export function explainPolicy(policy) {
  const lines = [];
  lines.push("policy.enabled = " + (policy.enabled === true));
  for (const [name, def] of Object.entries(policy.scopes || {})) {
    lines.push("scope " + name + " match=" + JSON.stringify(def && def.match));
  }
  for (const [id, entry] of Object.entries(policy.plugins || {})) {
    lines.push("plugin " + id + " mode=" + (entry?.mode || "keep") + (entry?.scopes ? " scopes=" + JSON.stringify(entry.scopes) : "") +
      (entry?.tools ? " tools=" + JSON.stringify(entry.tools) : "") + (entry?.sections ? " sections=" + JSON.stringify(entry.sections) : ""));
  }
  return lines.join("\n");
}

// ---- 自动获取插件（给 UI / CLI 用，不依赖用户手写插件 id）-------------------------
// 两个来源合并：
//   ① 安装清单：$DSH_HOME/profiles/*/package.json 的 dsh.profile.bundles + dependencies，
//      以及 $DSH_HOME/plugins/* 目录里的 package.json（name/version/description）。
//   ② 本轮观测：surface-catalog.json 里的 sections / tools —— 按命名规则归属到 owner 插件。

/** 观测到的 system section 属于哪个插件（按宿主命名约定）。 */
export function sectionOwner(name) {
  const n = String(name || "");
  if (n.startsWith("computer-use:")) return "dsh-cua";
  if (n.startsWith("infinite-gen-n:") || n.startsWith("genn:") || n.startsWith("gen5")) return "dsh-infinite-gen-n";
  if (n === "dsh-purge" || n.startsWith("dshpg-")) return "dsh-purge";
  if (n.startsWith("tool:")) return "host-tools";
  return "host-core";
}

/** 观测到的 tool 属于哪个插件（按工具名前缀）。 */
export function toolOwner(name) {
  const n = String(name || "");
  if (/^cua([_.]|$)|^computer_use/.test(n)) return "dsh-cua";
  if (/^nv_|^gen5_|^genn/.test(n)) return "dsh-infinite-gen-n";
  if (/^purge_/.test(n)) return "dsh-purge";
  return "host-tools";
}

const OWNER_ORDER = ["dsh-cua", "dsh-infinite-gen-n", "dsh-purge", "host-tools", "host-core"];

/** 给某 owner 生成建议的匹配模式（tools / sections）。 */
function suggestPatterns(id, observedTools, observedSections) {
  const tools = [];
  const sections = [];
  if (id === "dsh-cua") { tools.push("cua*", "computer_use*"); sections.push("computer-use:dsh-cua", "tool:cua*"); }
  else if (id === "dsh-infinite-gen-n") { tools.push("nv_*", "gen5_*"); sections.push("infinite-gen-n:*", "genn:*", "gen5*"); }
  else if (id === "dsh-purge") { tools.push("purge_*"); sections.push("dsh-purge", "dshpg-*"); }
  else if (id === "host-tools") { sections.push("tool:*"); for (const t of observedTools) tools.push(t); }
  else { for (const s of observedSections) sections.push(s); for (const t of observedTools) tools.push(t); }
  return { tools, sections };
}

/**
 * 自动检测：返回插件列表（含安装信息和观测到的 tools/sections + 建议模式）。
 * @param {string} dshHome
 * @param {{sections?: {name:string,chars:number}[], tools?: {name:string}[]}} [catalog] 默认读 surface-catalog.json
 */
export function discoverPlugins(dshHome, catalog) {
  const home = String(dshHome || "");
  if (!catalog) {
    try { catalog = JSON.parse(fs.readFileSync(catalogPath(home), "utf8")); } catch { catalog = null; }
  }
  const map = new Map();
  const add = (id, extra) => {
    if (!id) return null;
    if (!map.has(id)) map.set(id, { id, version: "", description: "", source: "", bundled: false, installed: false, tools: [], sections: [], textChars: 0 });
    const e = map.get(id);
    if (extra) for (const k of Object.keys(extra)) { if (extra[k] !== undefined && extra[k] !== "") e[k] = extra[k]; }
    return e;
  };
  // ① profile bundles / dependencies
  const profilesDir = path.join(home, "profiles");
  let profiles = [];
  try { profiles = fs.readdirSync(profilesDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name); } catch { /* 无 profiles */ }
  for (const prof of profiles) {
    let pkg = null;
    try { pkg = JSON.parse(fs.readFileSync(path.join(profilesDir, prof, "package.json"), "utf8")); } catch { continue; }
    const bundles = Array.isArray(pkg?.dsh?.profile?.bundles) ? pkg.dsh.profile.bundles : [];
    const deps = Object.keys(pkg?.dependencies || {});
    for (const name of new Set([...bundles, ...deps])) {
      let meta = null;
      for (const cand of [path.join(profilesDir, prof, "node_modules", name, "package.json"), path.join(home, "plugins", name, "package.json")]) {
        try { meta = JSON.parse(fs.readFileSync(cand, "utf8")); break; } catch { /* next */ }
      }
      add(name, {
        version: meta?.version || "",
        description: String(meta?.description || "").split("\n")[0].slice(0, 130),
        source: "profile:" + prof,
        bundled: bundles.includes(name),
        installed: Boolean(meta),
      });
    }
  }
  // ①b $DSH_HOME/plugins 下未在 profile 里列出的插件目录
  try {
    for (const d of fs.readdirSync(path.join(home, "plugins"), { withFileTypes: true })) {
      if (!d.isDirectory()) continue;
      let meta = null;
      try { meta = JSON.parse(fs.readFileSync(path.join(home, "plugins", d.name, "package.json"), "utf8")); } catch { continue; }
      const id = meta.name || d.name;
      if (!map.has(id)) add(id, { version: meta.version || "", description: String(meta.description || "").split("\n")[0].slice(0, 130), source: "plugins-dir", installed: true });
    }
  } catch { /* 无 plugins 目录 */ }

  // ② 观测到的 sections / tools → 归属 owner
  const secs = Array.isArray(catalog?.sections) ? catalog.sections : [];
  const tls = Array.isArray(catalog?.tools) ? catalog.tools : [];
  for (const s of secs) {
    const owner = sectionOwner(s?.name);
    const e = add(owner, { source: map.has(owner) ? undefined : "observed", installed: map.has(owner) ? true : false });
    if (e.sections.includes(String(s?.name || ""))) continue;
    e.sections.push(String(s?.name || ""));
    e.textChars += Number(s?.chars) || 0;
  }
  for (const t of tls) {
    const owner = toolOwner(t?.name);
    const e = add(owner, { source: map.has(owner) ? undefined : "observed" });
    const nm = String(t?.name || "");
    if (nm && !e.tools.includes(nm)) e.tools.push(nm);
  }
  const out = [...map.values()];
  for (const e of out) {
    e.toolCount = e.tools.length;
    e.sectionCount = e.sections.length;
    e.suggested = suggestPatterns(e.id, e.tools, e.sections);
    if (!e.source) e.source = "unknown";
  }
  out.sort((a, b) => {
    const ia = OWNER_ORDER.indexOf(a.id), ib = OWNER_ORDER.indexOf(b.id);
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib);
    return a.id.localeCompare(b.id);
  });
  return out;
}

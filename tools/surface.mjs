#!/usr/bin/env node
// tools/surface.mjs — surface 控制面 CLI（读写 $DSH_HOME/dsh-purge/surface-policy.json）。
//   node tools/surface.mjs list                       看 dsh-purge 观测到的 section/tool 与当前策略
//   node tools/surface.mjs on | off                   总开关
//   node tools/surface.mjs set <plugin> <mode> [--scopes a,b] [--tools pat,*] [--sections pat,*]
//   node tools/surface.mjs scope add <name> [--preset a,b] [--commands a,b] [--keywords a,b] [--always]
//   node tools/surface.mjs scope remove <name>
//   node tools/surface.mjs bind <sectionOrTool> <plugin> [--kind sections|tools]
//   node tools/surface.mjs preview                    看最近一轮的实际过滤结果（surface-last.json）
//   node tools/surface.mjs show                       policy 文本
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as ctl from "../lib/surface-control.js";

const DSH_HOME = process.env.DSH_HOME || path.join(os.homedir(), ".dsh");
const argv = process.argv.slice(2);
const cmd = argv[0] || "list";

function flag(name, dflt = "") {
  const i = argv.indexOf("--" + name);
  if (i < 0) return dflt;
  const v = argv[i + 1];
  return v && !v.startsWith("--") ? v : "";
}
const split = (s) => String(s || "").split(",").map((x) => x.trim()).filter(Boolean);

function loadPolicy() { return ctl.readPolicy(DSH_HOME); }
function save(p) { ctl.writePolicy(DSH_HOME, p); }

function cmdList() {
  const p = loadPolicy();
  console.log("DSH_HOME = " + DSH_HOME);
  console.log("policy   = " + ctl.policyPath(DSH_HOME) + "  enabled=" + (p.enabled === true));
  console.log(ctl.explainPolicy(p));
  console.log("");
  try {
    const cat = JSON.parse(fs.readFileSync(ctl.catalogPath(DSH_HOME), "utf8"));
    console.log("catalog updatedAt=" + cat.updatedAt + " activeScopes=[" + (cat.activeScopes || []).join(",") + "] policyEnabled=" + cat.policyEnabled);
    console.log("-- sections (" + cat.sections.length + ") --");
    for (const s of cat.sections) console.log("  " + String(s.chars).padStart(6) + "  " + s.name);
    console.log("-- tools (" + cat.tools.length + ") --");
    console.log("  " + cat.tools.map((t) => t.name).join(", "));
  } catch {
    console.log("(no surface-catalog.json yet — 重启 dsh 并发一轮消息后自动生成)");
  }
}

function cmdSet() {
  const plugin = argv[1]; const mode = argv[2];
  if (!plugin || !ctl.SURFACE_MODES.includes(mode)) {
    console.error("usage: surface set <plugin> <" + ctl.SURFACE_MODES.join("|") + "> [--scopes a,b] [--tools p1,p2] [--sections p1,p2]");
    process.exit(2);
  }
  const p = loadPolicy();
  p.plugins[plugin] = p.plugins[plugin] || {};
  p.plugins[plugin].mode = mode;
  const sc = split(flag("scopes")); if (sc.length) p.plugins[plugin].scopes = sc;
  const tl = split(flag("tools")); if (tl.length) p.plugins[plugin].tools = tl;
  const sl = split(flag("sections")); if (sl.length) p.plugins[plugin].sections = sl;
  save(p);
  console.log("set " + plugin + " -> " + mode + (sc.length ? " scopes=" + sc.join(",") : ""));
}

function cmdScope() {
  const sub = argv[1]; const name = argv[2];
  const p = loadPolicy();
  if (sub === "add" && name) {
    const match = {};
    const preset = split(flag("preset")); if (preset.length) match.preset = preset;
    const commands = split(flag("commands")); if (commands.length) match.commands = commands;
    const keywords = split(flag("keywords")); if (keywords.length) match.keywords = keywords;
    if (argv.includes("--always")) match.always = true;
    p.scopes[name] = { match };
    save(p); console.log("scope " + name + " = " + JSON.stringify(match));
  } else if (sub === "remove" && name) {
    delete p.scopes[name]; save(p); console.log("scope " + name + " removed");
  } else {
    console.error("usage: surface scope add <name> [--preset a,b] [--commands a,b] [--keywords a,b] [--always] | scope remove <name>");
    process.exit(2);
  }
}

function cmdBind() {
  const pattern = argv[1]; const plugin = argv[2];
  if (!pattern || !plugin) { console.error("usage: surface bind <pattern> <plugin> [--kind sections|tools]"); process.exit(2); }
  const kind = flag("kind", "sections") === "tools" ? "tools" : "sections";
  const p = loadPolicy();
  p.plugins[plugin] = p.plugins[plugin] || { mode: "keep" };
  p.plugins[plugin][kind] = Array.isArray(p.plugins[plugin][kind]) ? p.plugins[plugin][kind] : [];
  if (!p.plugins[plugin][kind].includes(pattern)) p.plugins[plugin][kind].push(pattern);
  save(p); console.log("bound " + kind + " pattern " + pattern + " -> " + plugin);
}

function cmdPreview() {
  const p = loadPolicy();
  console.log(ctl.explainPolicy(p));
  try {
    const last = JSON.parse(fs.readFileSync(ctl.lastPath(DSH_HOME), "utf8"));
    console.log("\nlast assemble: " + last.at + " enabled=" + last.enabled + " activeScopes=[" + (last.activeScopes || []).join(",") + "]");
    console.log("before: sections=" + last.before.sections + " chars=" + last.before.chars + " tools=" + last.before.tools);
    console.log("after : sections=" + last.after.sections + " chars=" + last.after.chars + " tools=" + last.after.tools);
    console.log("dropped sections(" + last.droppedSections.length + "): " + last.droppedSections.join(", "));
    console.log("dropped tools(" + last.droppedTools.length + "): " + last.droppedTools.join(", "));
    if (last.notes && last.notes.length) console.log("notes: " + last.notes.join(" | "));
  } catch {
    console.log("(no surface-last.json yet — 重启 dsh 并发一轮消息后生成)");
  }
}

switch (cmd) {
  case "list": cmdList(); break;
  case "on": { const p = loadPolicy(); p.enabled = true; save(p); console.log("surface enabled=true"); break; }
  case "off": { const p = loadPolicy(); p.enabled = false; save(p); console.log("surface enabled=false"); break; }
  case "set": cmdSet(); break;
  case "scope": cmdScope(); break;
  case "bind": cmdBind(); break;
  case "preview": cmdPreview(); break;
  case "show": console.log(fs.readFileSync(ctl.policyPath(DSH_HOME), "utf8")); break;
  default: console.log("usage: surface list|on|off|set|scope|bind|preview|show"); process.exit(cmd ? 2 : 0);
}

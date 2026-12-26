#!/usr/bin/env node
// tools/surface-discover-selftest.mjs — 自动获取插件（discoverPlugins）离线自测。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as ctl from "../lib/surface-control.js";

const home = path.join(os.tmpdir(), "dsh-purge-surface-discover-selftest");
fs.rmSync(home, { recursive: true, force: true });
fs.mkdirSync(path.join(home, "profiles", "desktop", "node_modules", "dsh-purge"), { recursive: true });
fs.mkdirSync(path.join(home, "profiles", "desktop", "node_modules", "dsh-infinite-gen-n"), { recursive: true });
fs.mkdirSync(path.join(home, "plugins", "dsh-purge"), { recursive: true });
fs.mkdirSync(path.join(home, "dsh-purge"), { recursive: true });

fs.writeFileSync(path.join(home, "profiles", "desktop", "package.json"), JSON.stringify({
  dependencies: { "dsh-purge": "file:../../plugins/dsh-purge", "dsh-infinite-gen-n": "file:../../plugins/dsh-infinite-gen-n" },
  dsh: { profile: { bundles: ["@deepseek-ai/dsh-base", "dsh-purge", "dsh-infinite-gen-n"] } },
}));
fs.writeFileSync(path.join(home, "profiles", "desktop", "node_modules", "dsh-purge", "package.json"), JSON.stringify({ name: "dsh-purge", version: "1.1.81", description: "purge" }));
fs.writeFileSync(path.join(home, "profiles", "desktop", "node_modules", "dsh-infinite-gen-n", "package.json"), JSON.stringify({ name: "dsh-infinite-gen-n", version: "3.1.5", description: "genn" }));
fs.writeFileSync(path.join(home, "plugins", "dsh-purge", "package.json"), JSON.stringify({ name: "dsh-purge", version: "1.1.81", description: "purge" }));

const catalog = {
  sections: [
    { name: "dsh-purge", chars: 2567 }, { name: "dshpg-capabilities", chars: 1050 },
    { name: "infinite-gen-n:global-system-prompt", chars: 28387 }, { name: "genn:tail-check", chars: 1592 },
    { name: "computer-use:dsh-cua", chars: 16542 },
    { name: "tool:pwsh", chars: 259 }, { name: "tool:read", chars: 160 }, { name: "tool:subagent", chars: 638 },
    { name: "context:file-reference", chars: 407 }, { name: "deployment:persona-suffix", chars: 48 },
  ],
  tools: ["apply_patch","pwsh","read","subagent","cua_run_code","nv_verify","gen5_verify","purge_apply","purge_status"].map((n) => ({ name: n })),
};
ctl.writePolicy(home, ctl.defaultPolicy());

let pass = 0, fail = 0;
const check = (name, cond, extra) => { if (cond) { pass++; console.log("PASS  " + name); } else { fail++; console.log("FAIL  " + name + "  " + (extra || "")); } };
const list = ctl.discoverPlugins(home, catalog);
const by = Object.fromEntries(list.map((d) => [d.id, d]));
console.log("discovered:", list.map((d) => d.id).join(", "));
check("cua detected from observation", by["dsh-cua"] && by["dsh-cua"].tools.includes("cua_run_code") && by["dsh-cua"].sections.includes("computer-use:dsh-cua") && by["dsh-cua"].textChars === 16542);
check("cua suggested patterns", by["dsh-cua"].suggested.tools.join(",") === "cua*,computer_use*" && by["dsh-cua"].suggested.sections.includes("computer-use:dsh-cua"));
check("infinite-gen-n from profile + observed", by["dsh-infinite-gen-n"] && by["dsh-infinite-gen-n"].version === "3.1.5" && by["dsh-infinite-gen-n"].bundled === true && by["dsh-infinite-gen-n"].tools.includes("nv_verify") && by["dsh-infinite-gen-n"].sections.includes("infinite-gen-n:global-system-prompt"));
check("dsh-purge from profile + observed", by["dsh-purge"] && by["dsh-purge"].tools.includes("purge_apply") && by["dsh-purge"].sections.includes("dsh-purge"));
check("host-tools bucket: tool:* sections + remaining tools", by["host-tools"] && by["host-tools"].sections.includes("tool:pwsh") && by["host-tools"].tools.includes("pwsh") && !by["host-tools"].tools.includes("cua_run_code") && by["host-tools"].suggested.sections.join() === "tool:*");
check("host-core bucket: remaining sections", by["host-core"] && by["host-core"].sections.includes("context:file-reference"));
check("@deepseek-ai/dsh-base from bundles (not installed locally)", by["@deepseek-ai/dsh-base"] && by["@deepseek-ai/dsh-base"].bundled === true && by["@deepseek-ai/dsh-base"].installed === false);
check("sorted order: cua first", list[0].id === "dsh-cua");
check("no catalog → still lists profile plugins", ctl.discoverPlugins(home).some((d) => d.id === "dsh-purge" && d.toolCount === 0));

// extra: state endpoint payload includes discovered (through the pure functions used by surface-http)
const catPath = ctl.catalogPath(home);
fs.writeFileSync(catPath, JSON.stringify(catalog));
const again = ctl.discoverPlugins(home);
check("reads catalog from disk when catalog arg omitted", again.find((d) => d.id === "dsh-cua").toolCount === 1);

console.log("\n" + (fail === 0 ? "ALL PASS" : "FAILURES") + "  pass=" + pass + " fail=" + fail);
process.exit(fail === 0 ? 0 : 1);

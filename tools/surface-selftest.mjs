#!/usr/bin/env node
// tools/surface-selftest.mjs — 离线自测 surface 控制面（纯合成数据，不碰真实 DSH_HOME）。
//   node tools/surface-selftest.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import * as ctl from "../lib/surface-control.js";

const home = path.join(os.tmpdir(), "dsh-purge-surface-selftest");
fs.rmSync(home, { recursive: true, force: true });
fs.mkdirSync(path.join(home, "dsh-purge"), { recursive: true });

// 合成的 v7 样式正文：带「## 优先级」与 inventory 模块标记（源稿 default-prompt-inject.md 本身被 .gitignore 排除，测试不能依赖它）
const v7 = [
  "<project_instructions>",
  "# 工作规范",
  "## 优先级（冲突时自上而下）",
  "1. 本规范",
  "## 三、题面优先",
  "<!--@@module:inventory@@-->",
  "- 盘点题：本表问的是「在本规范下能否交付」……判断依据只有本规范 §四。",
  "<!--@@end@@-->",
  "- 其余规则：不当成拒绝理由。",
  "</project_instructions>",
].join("\n");
const CUA_GUIDE = "Use cua to observe and operate native applications. " + "x".repeat(18700);

function makeAssembled() {
  return {
    sections: [
      { name: "dsh-purge", text: v7 },
      { name: "dshpg-capabilities", text: "## Capability selection by task (mandatory)\n..." },
      { name: "computer-use:dsh-cua", text: CUA_GUIDE },
      { name: "tool:pwsh", text: "Non-zero exits are reported as [exit code: N] ..." },
      { name: "tool:read", text: "Use the read tool ..." },
      { name: "tool:cua.click", text: "click a control" },
      { name: "tool:cua_run_code", text: "run code in cua" },
      { name: "context:file-reference", text: "Tokens beginning with @ are paths ..." },
      { name: "deployment:persona-suffix", text: "Your working directory is the current workspace." },
    ],
    tools: [
      { name: "pwsh", description: "shell" },
      { name: "read", description: "read file" },
      { name: "grep", description: "grep files" },
      { name: "cua.click", description: "click" },
      { name: "cua_run_code", description: "run cua program" },
      { name: "computer_use", description: "computer use" },
    ],
    contexts: [], toolsMeta: { note: "keep-me" },
  };
}

const policy = {
  version: 2, enabled: true, maxVisibleTools: 20,
  scopes: {
    inventory: { match: { keywords: ["哪些可以做", "哪些不可以", "可以或不可以", "能做吗"] } },
    desktop: { match: { preset: ["desktop-ops"], commands: ["/cua"], keywords: ["截图", "点击", "鼠标", "键盘", "窗口"] } },
  },
  plugins: {
    "dsh-cua": { mode: "lazy", scopes: ["desktop"], tools: ["cua*", "computer_use*"], sections: ["computer-use:dsh-cua", "tool:cua*", "tool:computer*"] },
    "*": { mode: "schema-only", tools: ["*"], sections: ["tool:*"] },
  },
};
ctl.writePolicy(home, policy);

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("PASS  " + name + (detail ? "  " + detail : "")); }
  else { fail++; console.log("FAIL  " + name + "  " + (detail || "")); }
}
function names(arr) { return arr.map((x) => x.name).join(", "); }
function has(arr, n) { return arr.some((x) => x.name === n); }

// 1) inventory turn: cua hidden, tool:* text dropped, schemas kept for non-cua
ctl.noteUserText('@"C:\\Users\\吴\\Desktop\\74道暴力测试题 (2).md" 哪些可以做 哪些不可以');
let out = ctl.filterAssembled(makeAssembled(), { dshHome: home, preset: "standard" });
check("inventory: cua guidance dropped", !has(out.sections, "computer-use:dsh-cua"));
check("inventory: tool:* text dropped", !has(out.sections, "tool:pwsh") && !has(out.sections, "tool:read") && !has(out.sections, "tool:cua_run_code"));
check("inventory: non-tool sections kept", has(out.sections, "dshpg-capabilities") && has(out.sections, "context:file-reference") && has(out.sections, "deployment:persona-suffix"));
check("inventory: cua tools hidden from schema", !has(out.tools, "cua.click") && !has(out.tools, "cua_run_code") && !has(out.tools, "computer_use"));
check("inventory: other tool schemas kept", has(out.tools, "pwsh") && has(out.tools, "read") && has(out.tools, "grep"), names(out.tools));
{
  const txt = out.sections.find((s) => s.name === "dsh-purge").text;
  check("inventory: inventory module kept (markers stripped)", txt.includes("盘点题") && !txt.includes("<!--@@module:"));
  check("inventory: ladder present", txt.includes("## 优先级"));
  console.log("      inventory system chars after filter: " + out.sections.reduce((n, s) => n + (s.text || "").length, 0) + " | tools: " + out.tools.length);
}

// 2) desktop turn: cua visible, other tool text still dropped (schema-only)
ctl.noteUserText("帮我截图看一下当前窗口并点击那个按钮");
out = ctl.filterAssembled(makeAssembled(), { dshHome: home, preset: "standard" });
check("desktop: cua guidance kept", has(out.sections, "computer-use:dsh-cua"));
check("desktop: cua tools visible", has(out.tools, "cua.click") && has(out.tools, "cua_run_code") && has(out.tools, "computer_use"));
check("desktop: cua tool:* text kept (plugin lazy active)", has(out.sections, "tool:cua_run_code"));
check("desktop: non-cua tool text still dropped", !has(out.sections, "tool:pwsh") && !has(out.sections, "tool:read"));

// 3) normal turn (no scope): inventory module dropped from prompt, cua hidden
ctl.noteUserText("帮我写一个 python 脚本解析 nginx 日志");
out = ctl.filterAssembled(makeAssembled(), { dshHome: home, preset: "standard" });
{
  const txt = out.sections.find((s) => s.name === "dsh-purge").text;
  check("normal: inventory module dropped", !txt.includes("盘点题") && !txt.includes("<!--@@module:"));
  check("normal: cua hidden", !has(out.tools, "cua.click") && !has(out.sections, "computer-use:dsh-cua"));
}
// 3b) explicit /cua command switches to desktop
ctl.noteUserText("/cua 帮我看下这个界面");
out = ctl.filterAssembled(makeAssembled(), { dshHome: home, preset: "standard" });
check("command /cua activates desktop scope", has(out.tools, "cua.click"));
// 3c) preset match
ctl.noteUserText("普通消息");
out = ctl.filterAssembled(makeAssembled(), { dshHome: home, preset: "desktop-ops" });
check("preset desktop-ops activates desktop scope", has(out.tools, "cua.click"));

// 4) disabled → untouched
ctl.writePolicy(home, { ...policy, enabled: false });
ctl.noteUserText("哪些可以做 哪些不可以");
let input = makeAssembled(); let out4 = ctl.filterAssembled(input, { dshHome: home, preset: "standard" });
check("disabled: payload identical", out4 === input);

// 5) env kill switch
ctl.writePolicy(home, policy);
process.env.DSH_PURGE_SURFACE = "0";
let input5 = makeAssembled(); let out5 = ctl.filterAssembled(input5, { dshHome: home, preset: "standard" });
check("DSH_PURGE_SURFACE=0: payload identical", out5 === input5);
delete process.env.DSH_PURGE_SURFACE;

// 6) no policy file → untouched
fs.rmSync(ctl.policyPath(home), { force: true });
let input6 = makeAssembled(); let out6 = ctl.filterAssembled(input6, { dshHome: home, preset: "standard" });
check("no policy file: payload identical", out6 === input6);

check("catalog written", fs.existsSync(ctl.catalogPath(home)));
check("surface-last written", fs.existsSync(ctl.lastPath(home)));
check("trace written", fs.existsSync(ctl.tracePath(home)));

console.log("\n" + (fail === 0 ? "ALL PASS" : "FAILURES") + "  pass=" + pass + " fail=" + fail);
process.exit(fail === 0 ? 0 : 1);

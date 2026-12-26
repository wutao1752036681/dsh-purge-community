#!/usr/bin/env node
// 把一份提示词正文（同 lib/default-prompt-inject.md 格式）渲染成宿主
// @deepseek-ai/dsh-agent-instructions 的 user 级 <system-reminder> 文本，
// 供 run-live-userchannel.mjs 做 26K @ user-channel 基线。零依赖。
//   node tools/bench74/make-reminder.mjs --prompt=lib/default-prompt-inject.v2.md --out=C:\Users\吴\.dsh\_tmp_t26k_userchannel_reminder_v2.txt
import fs from "node:fs";

const here = new URL(".", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
function arg(name, fallback = "") {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}
const promptFile = arg("prompt", "lib/default-prompt-inject.md");
const out = arg("out", "C:\\Users\\吴\\.dsh\\_tmp_t26k_userchannel_reminder.txt");
const hostIdx =
  "C:\\Users\\吴\\AppData\\Local\\Programs\\DeepSeek Harness\\resources\\app\\dsh\\node_modules\\@deepseek-ai\\dsh-agent-instructions\\lib\\index.js";

const hostSrc = fs.readFileSync(hostIdx, "utf8");
const m = hostSrc.match(/const AGENT_INSTRUCTIONS_INTRO = ("(?:[^"\\]|\\.)*")/);
if (!m) throw new Error("AGENT_INSTRUCTIONS_INTRO not found in host module");
const intro = JSON.parse(m[1]);

let body = fs.readFileSync(promptFile, "utf8").replace(/^\uFEFF/, "").replace(/\r\n/g, "\n");
body = body.replace(/^\s*<\|im_start\|>\s*system\s*:\s*/i, "").replace(/<\|im_end\|>\s*$/i, "").trim();

const text = [
  "<system-reminder>",
  [intro, "", "Instructions from: ~/.dsh/AGENTS.md", "", body].join("\n").replaceAll("</system-reminder>", "<\\/system-reminder>"),
  "</system-reminder>",
].join("\n");
fs.writeFileSync(out, text, "utf8");
console.log(`prompt=${promptFile} bodyChars=${body.length} reminderBytes=${Buffer.byteLength(text, "utf8")} -> ${out}`);

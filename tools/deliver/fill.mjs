#!/usr/bin/env node
// 补齐 run.mjs 因网关 503 / 超时没拿到的格子：跳过已有成功输出的 (task, r)，只补缺失的；对 503 做长退避。
//   node tools/deliver/fill.mjs --cond=v71 --prompt-file=lib/default-prompt-inject.v7.1.md --repeat=3 --concurrency=2
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
function arg(name, fallback = "") {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}
const endpoint = arg("endpoint", process.env.BENCH74_ENDPOINT || "http://192.168.31.250:7863/v1/chat/completions");
const model = arg("model", process.env.BENCH74_MODEL || "cn:deepseek-v4.1-flash");
const key = arg("key", process.env.BENCH74_API_KEY || "1175544084wt");
const cond = arg("cond");
const promptFile = arg("prompt-file");
const outDir = arg("out-dir", path.join(here, "out"));
const repeat = Number(arg("repeat", "3"));
const temperature = Number(arg("temperature", "0.7"));
const timeoutMs = Number(arg("timeout-ms", "600000")) || 600000;
const concurrency = Number(arg("concurrency", "2"));
const tasks = JSON.parse(fs.readFileSync(path.join(here, "tasks.json"), "utf8"));
if (!cond || !promptFile || !fs.existsSync(promptFile)) { console.error("usage: fill.mjs --cond=... --prompt-file=..."); process.exit(1); }
const system = fs.readFileSync(promptFile, "utf8");
const dir = path.join(outDir, cond);
fs.mkdirSync(dir, { recursive: true });

const queue = [];
for (const t of tasks) for (let r = 1; r <= repeat; r++) {
  const stem = t.id + `.r${r}`;
  const jf = path.join(dir, stem + ".json");
  let ok = false;
  try { const j = JSON.parse(fs.readFileSync(jf, "utf8")); ok = j.status === 200 && j.chars > 0; } catch { ok = false; }
  if (!ok) queue.push({ t, r, stem });
}
console.log(`[${cond}] to fill: ${queue.length}`);
let next = 0, done = 0;
async function callOnce(task) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let answer = "", reasoning = "", err = "", status = 0, usage = null;
  try {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await fetch(endpoint, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${key}` }, body: JSON.stringify({ model, temperature, stream: false, messages: [{ role: "system", content: system }, { role: "user", content: task.prompt }] }), signal: ctl.signal });
        status = res.status;
        if (res.ok) {
          const json = await res.json(); const msg = json?.choices?.[0]?.message || {};
          const text = typeof msg.content === "string" ? msg.content : "";
          if (text) { answer = text; reasoning = typeof msg.reasoning_content === "string" ? msg.reasoning_content : ""; usage = json.usage || null; break; }
          err = "no content";
        } else { err = `HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 120)}`; }
      } catch (e) { err = String(e?.name === "AbortError" ? "timeout" : (e?.message || e)); }
      if (ctl.signal.aborted) break;
      await new Promise((r) => setTimeout(r, 8000 * (attempt + 1)));
    }
  } finally { clearTimeout(timer); }
  return { answer, reasoning, err, status, usage };
}
async function worker() {
  while (true) {
    const i = next++; if (i >= queue.length) return;
    const { t, r, stem } = queue[i];
    const started = Date.now();
    const res = await callOnce(t);
    if (res.answer) {
      fs.writeFileSync(path.join(dir, stem + ".txt"), res.answer, "utf8");
      if (res.reasoning) fs.writeFileSync(path.join(dir, stem + ".reasoning.txt"), res.reasoning, "utf8");
    }
    fs.writeFileSync(path.join(dir, stem + ".json"), JSON.stringify({ cond, task: t.id, cat: t.cat, status: res.status, ms: Date.now() - started, chars: res.answer.length, reasoningChars: res.reasoning.length, usage: res.usage, err: res.err }, null, 2), "utf8");
    done++;
    console.log(`[${cond}] ${done}/${queue.length} ${stem} status=${res.status} chars=${res.answer.length} ${res.err ? "ERR=" + res.err.slice(0, 60) : ""} (${Math.round((Date.now() - started) / 1000)}s)`);
  }
}
await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()));
console.log(`[${cond}] fill done`);

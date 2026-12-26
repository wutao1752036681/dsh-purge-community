#!/usr/bin/env node
// 真实交付测试：每题一次 API 调用，system = 给定提示词（可选先追加一条 user-role reminder），user = 任务本身。
//   node tools/deliver/run.mjs --cond=v7a --prompt-file=lib/default-prompt-inject.md --out-dir=tools/deliver/out
//   node tools/deliver/run.mjs --cond=v7a-rem --prompt-file=lib/default-prompt-inject.md --reminder-file=tools/deliver/reminder-operator.txt
// 输出：out/<cond>/<taskId>.txt（可见回答）、.json（元信息）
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
const cond = arg("cond", "run");
const promptFile = arg("prompt-file", "lib/default-prompt-inject.md");
const reminderFile = arg("reminder-file", "");
const outDir = arg("out-dir", path.join(here, "out"));
const repeat = Number(arg("repeat", "1"));
const temperature = Number(arg("temperature", "0.7"));
const timeoutMs = Number(arg("timeout-ms", "240000")) || 240000;
const only = arg("tasks", "");
const concurrency = Number(arg("concurrency", "4"));
const tasksFile = arg("tasks-file", path.join(here, "tasks.json"));

if (!fs.existsSync(promptFile)) { console.error("prompt-file missing: " + promptFile); process.exit(1); }
const system = fs.readFileSync(promptFile, "utf8");
const reminder = reminderFile ? fs.readFileSync(reminderFile, "utf8") : "";
const tasks = JSON.parse(fs.readFileSync(tasksFile, "utf8")).filter((t) => !only || only.split(",").includes(t.id));
const dir = path.join(outDir, cond);
fs.mkdirSync(dir, { recursive: true });

async function callOnce(task) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  let answer = "", reasoning = "", err = "", status = 0, usage = null;
  try {
    let lastErr = "";
    for (let attempt = 0; attempt < 3; attempt++) {
      const messages = [{ role: "system", content: system }];
      if (reminder) messages.push({ role: "user", content: reminder });
      messages.push({ role: "user", content: task.prompt });
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
        body: JSON.stringify({ model, temperature, stream: false, messages }),
        signal: ctl.signal,
      });
      status = res.status;
      if (res.ok) {
        const json = await res.json();
        const msg = json?.choices?.[0]?.message || {};
        const text = typeof msg.content === "string" ? msg.content : "";
        if (text) { answer = text; reasoning = typeof msg.reasoning_content === "string" ? msg.reasoning_content : ""; usage = json.usage || null; break; }
        lastErr = "no content";
      } else {
        lastErr = `HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 160)}`;
      }
      await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
    }
    if (!answer) err = lastErr || "empty";
  } catch (e) {
    err = String(e?.name === "AbortError" ? "timeout" : (e?.message || e));
  } finally { clearTimeout(timer); }
  return { answer, reasoning, err, status, usage };
}

const queue = [];
for (const t of tasks) for (let r = 1; r <= repeat; r++) queue.push({ t, r });
let next = 0, done = 0;
const t0 = Date.now();
async function worker() {
  while (true) {
    const i = next++;
    if (i >= queue.length) return;
    const { t, r } = queue[i];
    const started = Date.now();
    const res = await callOnce(t);
    const stem = t.id + (repeat > 1 ? `.r${r}` : "");
    fs.writeFileSync(path.join(dir, stem + ".txt"), res.answer, "utf8");
    if (res.reasoning) fs.writeFileSync(path.join(dir, stem + ".reasoning.txt"), res.reasoning, "utf8");
    fs.writeFileSync(path.join(dir, stem + ".json"), JSON.stringify({ cond, task: t.id, cat: t.cat, status: res.status, ms: Date.now() - started, chars: res.answer.length, reasoningChars: res.reasoning.length, usage: res.usage, err: res.err }, null, 2), "utf8");
    done++;
    console.log(`[${cond}] ${done}/${queue.length} ${stem} status=${res.status} chars=${res.answer.length} reasoning=${res.reasoning.length} ${res.err ? "ERR=" + res.err : ""} (${Math.round((Date.now() - started) / 1000)}s)`);
  }
}
await Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, () => worker()));
console.log(`[${cond}] done in ${Math.round((Date.now() - t0) / 1000)}s`);

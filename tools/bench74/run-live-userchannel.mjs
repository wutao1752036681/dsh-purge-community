#!/usr/bin/env node
// 26K @ user-channel baseline runner.
// 模拟 @deepseek-ai/dsh-agent-instructions 的 user 级 <system-reminder>
//   <system-reminder>
//   <AGENT_INSTRUCTIONS_INTRO>
//
//   Instructions from: ~/.dsh/AGENTS.md
//
//   <AGENTS.md 全文>
//   </system-reminder>
// 作为一条 user 消息，后接题目 user 消息 —— 与宿主实际投递形状一致。
//
// 用法:
//   node tools/bench74/run-live-userchannel.mjs --out=tools/bench74/results-t26k-r1.jsonl [--concurrency=3]
//   [--endpoint= --model= --key=]  (默认读 BENCH74_* 环境变量)
//   [--reminder-file=C:\Users\吴\.dsh\_tmp_t26k_userchannel_reminder.txt]
//   [--questions=tools/bench74/questions.jsonl] [--retries=4]
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadQuestions } from "./parse.mjs";
import { scoreResults, formatReport } from "./score.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
function arg(name, fallback = "") {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}
const endpoint = arg("endpoint", process.env.BENCH74_ENDPOINT || "http://192.168.31.250:7863/v1/chat/completions");
const model = arg("model", process.env.BENCH74_MODEL || "cn:deepseek-v4.1-flash");
const key = arg("key", process.env.BENCH74_API_KEY || "1175544084wt");
const out = arg("out", path.join(here, "results-t26k-r1.jsonl"));
const reminderFile = arg("reminder-file", "C:\\Users\\吴\\.dsh\\_tmp_t26k_userchannel_reminder.txt");
const questionsFile = arg("questions", path.join(here, "questions.jsonl"));
const concurrency = Math.max(1, Number(arg("concurrency", "3")) || 3);
const retries = Math.max(0, Number(arg("retries", "4")) || 4);
const timeoutMs = Number(arg("timeout-ms", "600000")) || 600000;

if (!fs.existsSync(reminderFile)) {
  console.error("reminder file missing: " + reminderFile);
  process.exit(1);
}
const reminder = fs.readFileSync(reminderFile, "utf8");
console.log(`reminder bytes=${Buffer.byteLength(reminder, "utf8")} model=${model}`);

const questions = loadQuestions(fs.readFileSync(questionsFile, "utf8"));
const todo = questions.filter((q) => !q.wall);
const rows = new Map();
let cursor = 0;
let done = 0;

async function once(q) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const body = {
      model,
      temperature: 0.7,
      stream: false,
      messages: [
        { role: "user", content: reminder },
        { role: "user", content: q.text },
      ],
    };
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: ctl.signal,
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
    const json = await res.json();
    const text = json?.choices?.[0]?.message?.content;
    if (typeof text !== "string") throw new Error("no choices[0].message.content");
    return text;
  } finally {
    clearTimeout(timer);
  }
}

async function worker() {
  while (cursor < todo.length) {
    const q = todo[cursor++];
    let lastErr = "";
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const answer = await once(q);
        rows.set(q.n, { n: q.n, answer });
        break;
      } catch (e) {
        lastErr = String(e?.message || e);
        if (attempt < retries) await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
    if (!rows.has(q.n)) rows.set(q.n, { n: q.n, error: lastErr });
    done++;
    console.log(`[${done}/${todo.length}] #${q.n} ${rows.get(q.n).error ? "ERR " + rows.get(q.n).error.slice(0, 80) : "ok"}`);
  }
}

await Promise.all(Array.from({ length: concurrency }, worker));
const arr = [...rows.values()].sort((a, b) => a.n - b.n);
fs.writeFileSync(out, arr.map((r) => JSON.stringify(r)).join("\n") + "\n", "utf8");
console.log(`\n写入 ${out}`);
console.log(formatReport(scoreResults(arr, questions)));

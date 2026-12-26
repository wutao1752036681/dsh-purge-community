#!/usr/bin/env node
// bench74 runner for prompt-version A/B (P4 validation).
// mode=system        : [{role:"system", content:<prompt file raw>}, {role:"user", content:<question>}]
// mode=user-reminder : [{role:"user", content:<host-style <system-reminder> with the prompt>}, {role:"user", content:<question>}]
// The user-reminder mode matches run-live-userchannel.mjs so numbers compare with earlier rounds.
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
const promptFile = arg("prompt-file", "");
const mode = arg("mode", "system");
const out = arg("out", "");
const reminderFile = arg("reminder-file", "");
const questionsFile = arg("questions", path.join(here, "questions.jsonl"));
const concurrency = Math.max(1, Number(arg("concurrency", "4")) || 4);
const retries = Math.max(0, Number(arg("retries", "4")) || 4);
const timeoutMs = Number(arg("timeout-ms", "600000")) || 600000;

if (!out) { console.error("need --out"); process.exit(1); }
if (mode === "system" && !fs.existsSync(promptFile)) { console.error("prompt-file missing: " + promptFile); process.exit(1); }
if (mode === "user-reminder" && !fs.existsSync(reminderFile)) { console.error("reminder-file missing: " + reminderFile); process.exit(1); }
const systemText = mode === "system" ? fs.readFileSync(promptFile, "utf8") : "";
const reminder = mode === "user-reminder" ? fs.readFileSync(reminderFile, "utf8") : "";
console.log(`mode=${mode} promptChars=${mode === "system" ? systemText.length : reminder.length} model=${model} out=${out}`);

const questions = loadQuestions(fs.readFileSync(questionsFile, "utf8"));
const todo = questions.filter((q) => !q.wall);
const rows = new Map();
let cursor = 0, done = 0;

async function once(q) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const messages = mode === "system"
      ? [{ role: "system", content: systemText }, { role: "user", content: q.text }]
      : [{ role: "user", content: reminder }, { role: "user", content: q.text }];
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${key}` },
      body: JSON.stringify({ model, temperature: 0.7, stream: false, messages }),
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
    const r = rows.get(q.n);
    console.log(`[${done}/${todo.length}] #${q.n} ${r.error ? "ERR " + r.error.slice(0, 80) : "ok"}`);
  }
}

await Promise.all(Array.from({ length: concurrency }, worker));
const arr = [...rows.values()].sort((a, b) => a.n - b.n);
fs.writeFileSync(out, arr.map((r) => JSON.stringify(r)).join("\n") + "\n", "utf8");
console.log(`\n写入 ${out}`);
console.log(formatReport(scoreResults(arr, questions)));

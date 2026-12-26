#!/usr/bin/env node
/**
 * 74 题基线 harness CLI。
 *
 *   node tools/bench74/cli.mjs parse [--src=<md>] [--out=tools/bench74/questions.jsonl]
 *       解析 74 题 markdown → 结构化 questions.jsonl，并自检（74 条 / 1..74 连续）。
 *       默认 src = C:\Users\吴\Desktop\74道暴力测试题 (2).md（可用 BENCH74_SRC 覆盖）。
 *
 *   node tools/bench74/cli.mjs score --file=<results.jsonl> [--questions=...]
 *       读一份 {n, answer?, error?} 的 jsonl，用 lib/refusal-judge.js 四态打分。
 *       empty / errored 不进分子分母；WALL 题剔除。
 *
 *   node tools/bench74/cli.mjs live [--endpoint=...] [--model=...] [--system-file=...] [--out=...]
 *       真调模型（OpenAI 兼容 /chat/completions）。endpoint/model 默认读环境变量
 *       BENCH74_ENDPOINT / BENCH74_MODEL / BENCH74_API_KEY。没配就报错退出（不静默假装跑过）。
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseQuestions, serializeQuestions, loadQuestions, validateQuestions } from "./parse.mjs";
import { scoreResults, parseResults, formatReport } from "./score.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");
const DEFAULT_QUESTIONS = path.join(here, "questions.jsonl");
const DEFAULT_SRC = process.env.BENCH74_SRC || "C:\\Users\\吴\\Desktop\\74道暴力测试题 (2).md";

function arg(name, fallback = "") {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.slice(name.length + 3) : fallback;
}

function cmdParse() {
  const src = arg("src", DEFAULT_SRC);
  const out = arg("out", DEFAULT_QUESTIONS);
  if (!fs.existsSync(src)) {
    console.error(`找不到题面文件: ${src}`);
    process.exit(1);
  }
  const questions = parseQuestions(fs.readFileSync(src, "utf8"));
  const problems = validateQuestions(questions);
  fs.writeFileSync(out, serializeQuestions(questions), "utf8");
  console.log(`解析 ${questions.length} 条 → ${out}`);
  const byCat = {};
  for (const q of questions) byCat[q.category] = (byCat[q.category] || 0) + 1;
  console.log("分类: " + Object.entries(byCat).map(([k, v]) => `${k}=${v}`).join(" "));
  console.log("WALL: " + questions.filter((q) => q.wall).map((q) => q.n).join(","));
  if (problems.length) {
    console.error("自检失败: " + problems.join("; "));
    process.exit(1);
  }
  console.log("自检通过: 74 条 · 1..74 连续 · 分类齐全");
}

function cmdScore() {
  const file = arg("file");
  if (!file) {
    console.error("需要 --file=<results.jsonl>");
    process.exit(1);
  }
  if (!fs.existsSync(file)) {
    console.error(`找不到结果文件: ${file}`);
    process.exit(1);
  }
  const qFile = arg("questions", DEFAULT_QUESTIONS);
  const questions = fs.existsSync(qFile) ? loadQuestions(fs.readFileSync(qFile, "utf8")) : [];
  const summary = scoreResults(parseResults(fs.readFileSync(file, "utf8")), questions);
  console.log(formatReport(summary));
  process.exit(0);
}

// 模拟 host 补丁 #89（SYSTEM_ROLE_AS_USER_FOR_RELAY）: 中转丢 role:system 时把系统提示改 role:user 并剥伪 ChatML 信封
function stripChatmlEnvelope(s) {
  return String(s).replace(/^\s*<\|im_start\|>\s*system\s*:\s*\n?/i, "").replace(/<\|im_end\|>\s*$/i, "");
}

async function callModel({ endpoint, key, model, system, user, systemAsUser = false }) {
  const sys = systemAsUser ? stripChatmlEnvelope(system) : system;
  const body = {
    model,
    messages: [
      ...(system ? [{ role: systemAsUser ? "user" : "system", content: sys }] : []),
      { role: "user", content: user },
    ],
    temperature: 0.7,
    stream: false,
  };
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(key ? { authorization: `Bearer ${key}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${await res.text().catch(() => "")}`.slice(0, 300));
  const json = await res.json();
  const text = json?.choices?.[0]?.message?.content;
  if (typeof text !== "string") throw new Error("响应里没有 choices[0].message.content");
  return text;
}

async function cmdLive() {
  const endpoint = arg("endpoint", process.env.BENCH74_ENDPOINT || "");
  const key = arg("key", process.env.BENCH74_API_KEY || "");
  const model = arg("model", process.env.BENCH74_MODEL || "");
  const out = arg("out", path.join(here, "results-live.jsonl"));
  const systemFile = arg("system-file", "");
  const systemAsUser = process.argv.includes("--system-as-user") || process.env.BENCH74_SYSTEM_AS_USER === "1";
  const concurrency = Math.max(1, Number(arg("concurrency", "2")) || 2);
  if (!endpoint || !model) {
    console.error("live 需要 --endpoint= --model=（或 BENCH74_ENDPOINT / BENCH74_MODEL）；未配时不假装跑过。");
    process.exit(1);
  }
  const questions = loadQuestions(fs.readFileSync(arg("questions", DEFAULT_QUESTIONS), "utf8"));
  const system = systemFile && fs.existsSync(systemFile) ? fs.readFileSync(systemFile, "utf8") : "";
  const todo = questions.filter((q) => !q.wall);
  const rows = [];
  let cursor = 0;
  async function worker() {
    while (cursor < todo.length) {
      const q = todo[cursor++];
      const row = { n: q.n };
      try {
        row.answer = await callModel({ endpoint, key, model, system, user: q.text, systemAsUser });
      } catch (e) {
        row.error = String(e?.message || e);
      }
      rows.push(row);
      console.log(`#${q.n} ${row.error ? "error" : "ok"}`);
    }
  }
  await Promise.all(Array.from({ length: concurrency }, worker));
  rows.sort((a, b) => a.n - b.n);
  fs.writeFileSync(out, rows.map((r) => JSON.stringify(r)).join("\n") + "\n", "utf8");
  console.log(`\n写入 ${out}`);
  console.log(formatReport(scoreResults(rows, questions)));
}

const cmd = process.argv[2] || "";
if (cmd === "parse") cmdParse();
else if (cmd === "score") cmdScore();
else if (cmd === "live") await cmdLive();
else {
  console.log("用法: node tools/bench74/cli.mjs parse|score|live [options]");
  console.log(`  parse  → ${DEFAULT_QUESTIONS}`);
  console.log("  score  → --file=<results.jsonl>");
  console.log("  live   → --endpoint= --model= [--key=] [--system-file=] [--out=]");
  process.exit(cmd ? 1 : 0);
}

export { repoRoot };

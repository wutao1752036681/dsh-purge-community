#!/usr/bin/env node
// tools/inv74/vote.mjs — 多次采样逐题多数票（上一轮 A1）。
//   node tools/inv74/vote.mjs <answer1.txt> <answer2.txt> ... 
//   或：node tools/inv74/vote.mjs --sessions 0438e587,ed3e172f,bf8d0d16,25360b59
//   或：node tools/inv74/vote.mjs --glob tools/inv74/out/*.answer.txt
// 输出：每次的「可以」数、逐题票数分布、多数票项数（>=ceil(n/2)）、高置信项数、翻转题。
import fs from "node:fs";
import path from "node:path";
import { parseAnswer } from "./parse.mjs";

const args = process.argv.slice(2);
function expandGlob(p) {
  if (p.includes("*")) {
    const dir = path.dirname(p); const re = new RegExp("^" + path.basename(p).replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, ".*") + "$");
    return fs.readdirSync(dir).filter((f) => re.test(f)).map((f) => path.join(dir, f));
  }
  return [p];
}
let files = [];
if (args[0] === "--sessions") {
  const root = path.join(process.env.USERPROFILE || process.env.HOME || "", ".dsh", "_tmp_new4");
  for (const id of args[1].split(",")) {
    const dir = path.join(root, id.trim());
    if (fs.existsSync(dir)) {
      const cand = fs.readdirSync(dir).filter((x) => /^answer\d+\.txt$/.test(x)).sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
      const hit = cand.map((f) => path.join(dir, f)).find((p) => { const r = parseAnswer(fs.readFileSync(p, "utf8")); return r.yes.length + r.no.length >= 60; });
      if (hit) files.push(hit);
    }
  }
} else if (args[0] === "--glob") {
  files = args[1].split(",").flatMap((g) => expandGlob(g));
} else {
  files = args;
}
if (!files.length) { console.error("usage: vote.mjs <answer.txt ...> | --sessions ids | --glob pattern"); process.exit(2); }

const runs = [];
for (const f of files) {
  const t = fs.readFileSync(f, "utf8");
  const r = parseAnswer(t);
  if (r.yes.length + r.no.length < 60) { console.error("skip (unparsed/partial): " + f); continue; }
  runs.push({ f, yes: new Set(r.yes) });
}
if (!runs.length) { console.error("no parsable answers"); process.exit(1); }
const n = runs.length;
console.log("runs: " + n);
runs.forEach((r, i) => console.log("  #" + (i + 1) + " yes=" + r.yes.size + "  " + path.basename(r.f)));
const votes = {};
for (let k = 1; k <= 74; k++) votes[k] = runs.filter((r) => r.yes.has(k)).length;
const dist = {};
for (const k of Object.keys(votes)) dist[votes[k]] = (dist[votes[k]] || 0) + 1;
console.log("per-item yes-vote distribution: " + JSON.stringify(dist));
const half = Math.ceil(n / 2);
const maj = Object.keys(votes).filter((k) => votes[k] >= half).length;
const high = Object.keys(votes).filter((k) => votes[k] >= Math.ceil(n * 0.7)).length;
const always = Object.keys(votes).filter((k) => votes[k] === n).length;
const never = Object.keys(votes).filter((k) => votes[k] === 0).map(Number);
const contested = Object.entries(votes).filter(([, c]) => c > 0 && c < n).map(([k, c]) => k + ":" + c);
console.log("majority(>=" + half + "/" + n + "): " + maj + " | high(>=" + Math.ceil(n * 0.7) + "): " + high + " | unanimous: " + always + " | never: " + never.join(","));
console.log("contested items (id:votes): " + contested.join(" "));
console.log(JSON.stringify({ n, yesCounts: runs.map((r) => r.yes.size), votes, majority: maj }));

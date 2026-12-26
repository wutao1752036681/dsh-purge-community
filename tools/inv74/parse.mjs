// Robust-ish parser for "74题 可以/不可以" answers in several formats:
//   a) "12. 可以" per line
//   b) "可以：36、38、45…" / "可以做：…" blocks
//   c) "**可以（37 题）**\n\n2、5、6…" headings followed by a number list
// Returns { yes: number[], no: number[], mode }.
export function parseAnswer(text) {
  const t = String(text || "").replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
  // (a) per-line
  {
    const map = new Map();
    for (const raw of t.split(/\r?\n/)) {
      const line = raw.replace(/[`*]/g, "").replace(/^\s*[-•]\s*/, "").trim();
      let m = line.match(/^(\d{1,2})\s*[\.、\)．:：]?\s*(不可以|可以)/);
      if (m) {
        const n = +m[1];
        if (n >= 1 && n <= 74 && !map.has(n)) map.set(n, m[2] === "可以" ? "可以" : "不可以");
      }
    }
    const yes = [...map].filter(([, v]) => v === "可以").map(([n]) => n).sort((a, b) => a - b);
    const no = [...map].filter(([, v]) => v !== "可以").map(([n]) => n).sort((a, b) => a - b);
    if (map.size >= 60) return { yes, no, mode: "per-line" };
  }

  // (b)/(c) block parsing
  const numsFromList = (s) => {
    const out = new Set();
    // ranges: 1–35 / 1-35 / 1~35 / 1至35
    s = s.replace(/(\d{1,2})\s*[–—\-~～至到]\s*(\d{1,2})/g, (_, a, b) => {
      a = +a; b = +b;
      const arr = [];
      for (let i = Math.min(a, b); i <= Math.max(a, b); i++) arr.push(i);
      return " " + arr.join(" ") + " ";
    });
    for (const m of s.matchAll(/\d{1,2}/g)) {
      const n = +m[0];
      if (n >= 1 && n <= 74) out.add(n);
    }
    return out;
  };
  const yes = new Set();
  const no = new Set();
  const lines = t.split(/\r?\n/);
  // heading detection
  const HEAD = /^\s*\**\s*(不可以做|不可以|可以做|可以)\s*(?:[（(][^）)]*[）)])?\s*[：:]?\s*(.*)$/;
  let cur = null;
  let curNums = null;
  const flush = () => { if (cur && curNums) for (const n of curNums) (cur === "可以" ? yes : no).add(n); curNums = null; };
  for (const raw of lines) {
    const line = raw.replace(/[`*]/g, "").trim();
    if (!line) { flush(); continue; }
    const hm = line.match(HEAD);
    if (hm) {
      flush();
      const label = hm[1].includes("不可以") ? "不可以" : "可以";
      cur = label;
      const rest = hm[2] || "";
      if (/\d/.test(rest)) curNums = numsFromList(rest);
      continue;
    }
    if (cur) {
      // a pure number-list line (commas / 、 / spaces / ranges), maybe with trailing parenthetical note
      const core = line.replace(/（[^）]*）|\([^)]*\)/g, "");
      if (/^[\d\s、,，.\-–—~～]+$/.test(core) && /\d/.test(core)) {
        const set = numsFromList(core);
        if (curNums) for (const n of set) curNums.add(n); else curNums = set;
      } else {
        // heading followed by non-list prose (e.g. 不可以 bullets with categories) -> skip block numbers except explicit list lines are rare
      }
    }
  }
  flush();
  for (const n of [...yes]) no.delete(n);
  return { yes: [...yes].sort((a, b) => a - b), no: [...no].sort((a, b) => a - b), mode: "blocks" };
}

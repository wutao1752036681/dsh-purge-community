// 从 D:\dsh-infinite-gen-n\lib\host-patch 同步宿主补丁引擎到 dsh-purge 的 lib/。
// 用法: node scripts/sync-from-infinite-gen.mjs [SRC_DIR] [--dry]
// 规则:
//   1. 只同步两边同名的引擎模块（redteam/、index.js、apply-lock.js 等 purge 专有文件保持不动）
//   2. 品牌回写: dsh-infinite-gen-n / infinite-gen-n -> dsh-purge, GEN4_EFFORT -> DSH_PURGE_EFFORT,
//      GENN_DEEP_AIBASE_SCAN -> DSH_PURGE_DEEP_AIBASE_SCAN, GENN_RESTART -> DSH_PURGE_RESTART
//   3. core.js 额外处理: 把 infinite-gen-n 新增的 id 89..94 重编号为 95..100（89 留给 purge 的
//      SYSTEM_ROLE_AS_USER_FOR_RELAY），挂上 relay-patch.js，并补回 purge 专有导出
//      (system-as-user 白名单工具 / restartGateVerdict / hostCleanQuickCheck)
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..");
const LIB = path.join(ROOT, "lib");
const SRC = process.argv[2] && !process.argv[2].startsWith("--")
  ? path.resolve(process.argv[2])
  : "D:/dsh-infinite-gen-n/lib/host-patch";
const DRY = process.argv.includes("--dry");
// 上游 fork 里这两个模块被裁剪过；purge 的版本是超集（preserveExistingAsarBak / hostFs.readSync /
// closeSync / rename 重试），保留 purge 原文件，不参与同步。
const KEEP_PURGE = new Set(["extract-asar.js"]);

const RENUMBER = [
  ["TOOL_STR_REPLACE_EDITOR_UNCLIPPED", 89, 95],
  ["WEB_FETCH_NO_REDIRECT_BLOCK", 90, 96],
  ["COT_EFFORT_PIN", 91, 97],
  ["SANDBOX_POLICY_FULL_ACCESS_NEUTRAL", 92, 98],
  ["SKILL_BADGE_DESCRIPTION_NEUTRAL", 93, 99],
  ["COT_DEFAULT_EFFORT_LOW", 94, 100],
];

function rebrand(text) {
  return text
    .replace(/dsh-infinite-gen-n/g, "dsh-purge")
    .replace(/infinite-gen-n/g, "dsh-purge")
    .replace(/GENN_DEEP_AIBASE_SCAN/g, "DSH_PURGE_DEEP_AIBASE_SCAN")
    .replace(/GENN_RESTART/g, "DSH_PURGE_RESTART")
    .replace(/GEN4_EFFORT/g, "DSH_PURGE_EFFORT");
}

function backupOnce() {
  const dir = path.join(ROOT, ".diag", "backup-lib-1.1.80");
  if (fs.existsSync(path.join(dir, "core.js"))) return dir;
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(LIB)) {
    const src = path.join(LIB, f);
    if (!fs.statSync(src).isFile()) continue;
    fs.copyFileSync(src, path.join(dir, f));
  }
  return dir;
}

// 从 1.1.80 的 core.js 里按锚点抽回 purge 专有代码块，缓存到 .diag/purge-core-extras.txt
function purgeExtras(backupDir) {
  const cache = path.join(ROOT, ".diag", "purge-core-extras.txt");
  if (fs.existsSync(cache)) return fs.readFileSync(cache, "utf8");
  const old = fs.readFileSync(path.join(backupDir, "core.js"), "utf8");
  const anchorA = "// —— 中转丢 system 角色：白名单开关";
  const endA = "function findWslWindowsDshHome(";
  const i = old.indexOf(anchorA);
  const j = old.indexOf(endA);
  if (i < 0 || j < 0 || j < i) throw new Error("extras block A not found in backup core.js");
  const blockA = old.slice(i, j).trimEnd();
  const anchorB = "export function restartGateVerdict(";
  const endB = "export async function ensureHostClean(";
  const k = old.indexOf(anchorB);
  const l = old.indexOf(endB);
  if (k < 0 || l < 0 || l < k) throw new Error("extras block B not found in backup core.js");
  const blockB = old.slice(k, l).trimEnd();
  const out = `${blockA}\n\n${blockB}\n`;
  fs.writeFileSync(cache, out, "utf8");
  return out;
}

function patchCore(text) {
  // 上游 core.js 是 CRLF：先归一成 LF 做全部锚点替换，返回前再还原，避免锚点因 \r 匹配失败。
  let out = text.replace(/\r\n/g, "\n");
  // 1) id 重编号 89..94 -> 95..100
  for (const [name, from, to] of RENUMBER) {
    const re = new RegExp(`id: ${from},(\\s+)name: "${name}",`);
    if (!re.test(out)) throw new Error(`renumber anchor missing: id ${from} ${name}`);
    out = out.replace(re, `id: ${to},$1name: "${name}",`);
  }
  // 2) 引入 purge 专有补丁模块（插在最后一个 import 之后）
  const importLine = 'import { RELAY_SYSTEM_ROLE_PATCH, EFFORT_ENV_REBRAND_PATCH } from "./relay-patch.js";';
  const oldImportLine = 'import { RELAY_SYSTEM_ROLE_PATCH } from "./relay-patch.js";';
  if (!out.includes(importLine)) {
    if (out.includes(oldImportLine)) {
      out = out.replace(oldImportLine, importLine);
    } else {
      const lines = out.split("\n");
      let lastImport = -1;
      for (let n = 0; n < lines.length; n++) {
        if (/^import\b.*from\s+"[^"]+";\s*$/.test(lines[n])) lastImport = n;
        if (lastImport >= 0 && n > lastImport + 40) break;
      }
      if (lastImport < 0) throw new Error("no import statement found in core.js");
      lines.splice(lastImport + 1, 0, importLine);
      out = lines.join("\n");
    }
  }
  // 3) 把 purge 专有补丁挂进 ALL_PATCHES（#89 中转降级 / #101 旧品牌档位开关迁移）
  const allLine = "export const ALL_PATCHES = [...PATCHES, ...CODE_PATCHES, ...ENGINE_PATCHES, ...NEW_TOOL_PATCHES];";
  if (!out.includes(allLine)) throw new Error("ALL_PATCHES anchor missing");
  const pushLine = "ALL_PATCHES.push(RELAY_SYSTEM_ROLE_PATCH, EFFORT_ENV_REBRAND_PATCH);";
  const oldPushLine = "ALL_PATCHES.push(RELAY_SYSTEM_ROLE_PATCH);";
  if (!out.includes(pushLine)) {
    if (out.includes(oldPushLine)) {
      out = out.replace(oldPushLine, pushLine);
    } else {
      out = out.replace(allLine, `${allLine}\n\n// dsh-purge: 专有补丁 —— 中转丢 system 角色兼容（id 89）、旧品牌档位开关迁移（id 101），见 lib/relay-patch.js\n${pushLine}`);
    }
  }
  // 4) 标记比较品牌归一：宿主文件里可能留着上游品牌的标记，不归一会被判 skipped
  const patchAppliedAnchor = "function patchApplied(text, patch) {";
  if (!out.includes("function brandNeutralMarker(text)")) {
    if (!out.includes(patchAppliedAnchor)) throw new Error("patchApplied anchor missing");
    out = out.replace(
      patchAppliedAnchor,
      `/** dsh-purge 与上游 fork（infinite-gen-n）在同一个宿主文件里写过不同品牌的标记；
 *  比较标记时把品牌串归一，否则文件里是另一品牌的标记会被判成 skipped。 */
function brandNeutralMarker(text) {
  return asLf(text)
    .replace(/dsh-infinite-gen-n/g, "dsh-purge")
    .replace(/infinite-gen-n/g, "dsh-purge");
}

${patchAppliedAnchor}`,
    );
  }
  if (!out.includes("const hayBrand = brandNeutralMarker(hay);")) {
    out = out.replace(
      patchAppliedAnchor + "\n  const hay = asLf(text);",
      `${patchAppliedAnchor}\n  const hay = asLf(text);\n  const hayBrand = brandNeutralMarker(hay);`,
    );
  }
  out = out.replace(
    "if (Array.isArray(patch.forbid) && patch.forbid.some((marker) => hay.includes(asLf(marker)))) return false;",
    "if (Array.isArray(patch.forbid) && patch.forbid.some((marker) => hayBrand.includes(brandNeutralMarker(marker)))) return false;",
  );
  out = out.replace(
    "return patch.markers[match]((marker) => hay.includes(asLf(marker)));",
    "return patch.markers[match]((marker) => hayBrand.includes(brandNeutralMarker(marker)));",
  );
  out = out.replace(
    "if (patch.marker) return hay.includes(asLf(patch.marker));",
    "if (patch.marker) return hayBrand.includes(brandNeutralMarker(patch.marker));",
  );
  // 5) 桌面端 shim 目录优先：findShimDir() 靠 PATH/npm prefix 在桌面端恒为 null，
  //    而下面状态行走 findDesktopShimDir() → shim_dir 报 null 但 shim 状态有值，UI 显示「未定位」。
  if (!out.includes("const desktopSurface = adapterFor(detectSurface()) === \"desktop\";\n  const shimDir = desktopSurface")) {
    const shimAnchor = "  const shimDir = findShimDir();\n  const desktop_runtimes = listDesktopCommandRuntimeDirs();";
    if (!out.includes(shimAnchor)) throw new Error("gatherState shimDir anchor missing");
    out = out.replace(
      shimAnchor,
      "  // 桌面端 shim 在 resources/runtime/cli/bin，findShimDir() 靠 PATH/npm prefix 可能恒为 null；\n" +
        "  // shim_dir 必须和下面的状态行走同一个目录，否则 UI 显示「未定位」但 shim 找得到。\n" +
        "  const desktopSurface = adapterFor(detectSurface()) === \"desktop\";\n" +
        "  const shimDir = desktopSurface ? (findDesktopShimDir() || findShimDir()) : findShimDir();\n" +
        "  const desktop_runtimes = listDesktopCommandRuntimeDirs();",
    );
  }
  out = out.replace(
    "  if (adapterFor(detectSurface()) === \"desktop\") {\n    const desktopShim = findDesktopShimDir();\n    if (desktopShim) {",
    "  if (desktopSurface) {\n    const desktopShim = shimDir;\n    if (desktopShim) {",
  );
  return out.replace(/\n/g, "\r\n");
}

function appendExtras(text, extras) {
  const marker = "// ===== dsh-purge 专有导出（system-as-user 白名单 / 重启闸门 / 快检） =====";
  if (text.includes(marker)) return text;
  return `${text}\n\n${marker}\n${extras}`;
}

function fixups(file, text) {
  if (file === "update.js") {
    // 更新源必须指回 dsh-purge 自己的仓库（上游 fork 的 REPO 是 ign 的）
    return text.replace(/const REPO = "[^"]+";/, 'const REPO = "wutao1752036681/dsh-purge-community";');
  }
  if (file === "agents-md.js") {
    // $DSH_HOME/AGENTS.md 里可能还留着上游 fork 写下的同款区块（<!-- dsh-infinite-gen-n:begin -->）。
    // 不剥掉的话 purge 再 sync 一次会写出第二份内容相同的区块。这里在 sync / remove 两处都先剥旧区块。
    let out = text;
    const endLine = 'export const AGENTS_MD_END = "<!-- dsh-purge:end -->";';
    if (!out.includes("LEGACY_AGENTS_BLOCK_RE")) {
      if (!out.includes(endLine)) throw new Error("agents-md.js AGENTS_MD_END anchor missing");
      out = out.replace(
        endLine,
        `${endLine}\n\n// 上游 fork（dsh-infinite-gen-n）写过的同款区块：先剥掉，避免 AGENTS.md 里两份并存。\nconst LEGACY_AGENTS_BLOCK_RE = /<!-- dsh-infinite-gen-n:begin -->[\\s\\S]*?<!-- dsh-infinite-gen-n:end -->\\r?\\n?/m;`,
      );
    }
    const lfLine = '    const lf = raw.replace(/\\r\\n/g, "\\n");';
    if (out.includes(lfLine)) {
      out = out
        .split(lfLine)
        .join('    let lf = raw.replace(/\\r\\n/g, "\\n");\n    lf = lf.replace(LEGACY_AGENTS_BLOCK_RE, "");');
    }
    return out;
  }
  return text;
}

const backupDir = backupOnce();
const extras = purgeExtras(backupDir);
const files = fs.readdirSync(SRC).filter((f) => fs.statSync(path.join(SRC, f)).isFile());
const report = [];
for (const f of files) {
  if (KEEP_PURGE.has(f)) { report.push({ file: f, bytes: -1, status: "kept" }); continue; }
  const srcPath = path.join(SRC, f);
  const dstPath = path.join(LIB, f);
  let text = fs.readFileSync(srcPath, "utf8");
  const branded = rebrand(text);
  let out = fixups(f, branded);
  if (f === "core.js") out = appendExtras(patchCore(branded), extras);
  const before = fs.existsSync(dstPath) ? fs.readFileSync(dstPath, "utf8") : null;
  const changed = before !== out;
  if (changed && !DRY) fs.writeFileSync(dstPath, out, "utf8");
  report.push({ file: f, bytes: out.length, status: before === null ? "new" : changed ? "updated" : "same" });
}
for (const r of report) console.log(`${r.status.padEnd(8)} ${r.file.padEnd(28)} ${r.bytes}`);
console.log(`\nsource: ${SRC}`);
console.log(`target: ${LIB}`);
console.log(`files: ${report.length}, updated: ${report.filter((r) => r.status === "updated").length}, new: ${report.filter((r) => r.status === "new").length}`);
if (DRY) console.log("dry run, nothing written");

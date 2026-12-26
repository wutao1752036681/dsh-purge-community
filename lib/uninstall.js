import fs from "node:fs";
import { promises as fsp } from "node:fs";
import path from "node:path";
import * as core from "./core.js";
import * as hostctl from "./host.js";
import * as rules from "./rules.js";
import * as updater from "./update.js";
import { clearDrillGrant } from "./drill-grant.js";
import { unsafeDeleteReason, PURGE_RESIDUE_NAMES } from "./delete-guard.js";

const PURGE_ID = "dsh-purge";

export function wasApplied(state) {
  if (!state) return false;
  if (state.has_backup) return true;
  if (Number(state.patches_applied) > 0) return true;
  return [state.shim_cmd, state.shim_ps1, state.shim_bin].includes("patched");
}

export function shouldDeletePluginTree(dir, dshHome = core.findDshHome()) {
  if (!dir) return false;
  let real;
  try {
    real = fs.realpathSync(dir);
  } catch {
    real = path.resolve(dir);
  }
  const n = real.replace(/[/\\]+/g, "/").toLowerCase();
  if (n.includes("/node_modules/dsh-purge")) return true;
  let home;
  try {
    home = fs.realpathSync(dshHome);
  } catch {
    home = path.resolve(dshHome);
  }
  const homeN = home.replace(/[/\\]+/g, "/").toLowerCase();
  return n.startsWith(`${homeN}/profiles/`);
}

function isPurgeRef(item) {
  if (typeof item === "string") return item === PURGE_ID || item.startsWith(`${PURGE_ID}@`);
  const id = item && (item.id || item.name);
  return id === PURGE_ID;
}

/**
 * 所有可能写着 dsh-purge 的清单字段。
 *
 * DSH 的 profile manifest 把 bundle 选择放在 `dsh.profile.bundles`
 * （@deepseek-ai/dsh-package-manifest 的 DshProfileManifest），顶层
 * `bundles` / `plugins` 只是旧式写法。只清顶层时 dependency 删了、
 * `dsh.profile.bundles` 里的名字还在 → loader 照样按名字加载 → 正是
 * 「安装列表里看不到、却还在跑」的僵尸。
 */
function purgeListRefs(pkg) {
  const refs = [];
  if (!pkg || typeof pkg !== "object") return refs;
  for (const key of ["bundles", "plugins"]) {
    if (Array.isArray(pkg[key])) refs.push({ owner: pkg, key });
  }
  const profile = pkg.dsh && typeof pkg.dsh === "object" ? pkg.dsh.profile : null;
  if (profile && typeof profile === "object") {
    for (const key of ["bundles", "plugins"]) {
      if (Array.isArray(profile[key])) refs.push({ owner: profile, key });
    }
  }
  return refs;
}

export function stripPluginFromPackage(pkg) {
  if (!pkg || typeof pkg !== "object") return false;
  let changed = false;
  for (const key of ["dependencies", "devDependencies", "optionalDependencies", "peerDependencies"]) {
    if (pkg[key] && Object.prototype.hasOwnProperty.call(pkg[key], PURGE_ID)) {
      delete pkg[key][PURGE_ID];
      changed = true;
    }
  }
  for (const { owner, key } of purgeListRefs(pkg)) {
    const next = owner[key].filter((item) => !isPurgeRef(item));
    if (next.length !== owner[key].length) {
      owner[key] = next;
      changed = true;
    }
  }
  return changed;
}

function readJson(fp) {
  try {
    return JSON.parse(fs.readFileSync(fp, "utf8"));
  } catch {
    return null;
  }
}

function writeJson(fp, value) {
  fs.writeFileSync(fp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function pkgMentionsPurge(pkg) {
  if (!pkg) return false;
  if (pkg.dependencies?.[PURGE_ID] || pkg.devDependencies?.[PURGE_ID]) return true;
  return purgeListRefs(pkg).some(({ owner, key }) => owner[key].some(isPurgeRef));
}

export function listInstalledProfiles(dshHome = core.findDshHome()) {
  const root = path.join(dshHome, "profiles");
  if (!fs.existsSync(root)) return [];
  let names = [];
  try {
    names = fs.readdirSync(root);
  } catch {
    return [];
  }
  const out = [];
  for (const name of names) {
    const dir = path.join(root, name);
    const pkgPath = path.join(dir, "package.json");
    const pkg = readJson(pkgPath);
    const nm = path.join(dir, "node_modules", "dsh-purge");
    if (!pkgMentionsPurge(pkg) && !fs.existsSync(nm)) continue;
    const spec = pkg?.dependencies?.[PURGE_ID] || pkg?.devDependencies?.[PURGE_ID] || "";
    const selected = purgeListRefs(pkg).some(({ owner, key }) => owner[key].some(isPurgeRef));
    out.push({ name, dir, spec: String(spec || ""), pkgPath, hasModule: fs.existsSync(nm), selected });
  }
  return out;
}

async function unlinkIfExists(fp) {
  try {
    await fsp.unlink(fp);
    return true;
  } catch (e) {
    if (e && e.code === "ENOENT") return false;
    throw e;
  }
}

async function rmIfExists(fp) {
  try {
    await fsp.rm(fp, { recursive: true, force: true });
    return true;
  } catch {
    return false;
  }
}

async function removeOverride(dshHome) {
  const fp = core.findOverrideFile(dshHome);
  const ok = await unlinkIfExists(fp);
  return { path: fp, removed: ok };
}

async function resetRules(dshHome) {
  const reset = await rules.resetToOriginal(dshHome);
  const dir = rules.rulesDir(dshHome);
  const removedDir = await rmIfExists(dir);
  return { ...reset, rules_dir: dir, rules_dir_removed: removedDir };
}

function pathExists(fp) {
  try {
    fs.lstatSync(fp);
    return true;
  } catch {
    return false;
  }
}

/**
 * 重启后要删的目录清单。
 *
 * 两条硬规矩：
 *   1. 记的是**清单里写的路径本身**，不是 realpath。profile 下的
 *      node_modules/dsh-purge 常常是指向仓库的 junction，realpath 之后是源码目录，
 *      记进清单再 rm -r 就是删仓库。
 *   2. 每一项都先过 delete-guard：DSH_HOME / 用户目录 / 源码仓库 / 系统目录一律拒。
 *      `PURGE_RESIDUE_NAMES` 里的名字（redteam、system-as-user.txt …）要显式放行。
 */
export function collectCleanupDirs(profiles, dshHome = core.findDshHome(), extraNames = PURGE_RESIDUE_NAMES) {
  const seen = new Set();
  const cleanup = [];
  const guard = { dshHome, extraNames };

  const remember = (dir) => {
    const abs = path.resolve(dir);
    const key = abs.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    cleanup.push(abs);
  };

  const rememberGuarded = (dir) => {
    if (!dir) return;
    if (unsafeDeleteReason(dir, guard)) return; // 不存在 / 被护栏拒 → 不入清单
    remember(dir);
  };

  for (const p of profiles) {
    const nm = path.join(p.dir, "node_modules", "dsh-purge");
    if (!pathExists(nm)) continue;
    rememberGuarded(nm); // junction 只摘链接本身
  }

  rememberGuarded(path.join(dshHome, "dsh-purge"));
  for (const name of extraNames) rememberGuarded(path.join(dshHome, name));

  // prompt-inject.md：uninstallPurge 里已经 unlink 过一次，但插件此刻还挂在内存里，
  // 400ms 的 assemble 定时器会立刻把它 seed 回来。真正的删除只能发生在宿主退出之后，
  // 所以要无条件记进清单（此刻「不存在」不代表重启时不存在）。
  try {
    const overrideFp = core.findOverrideFile(dshHome);
    if (path.basename(overrideFp).toLowerCase() === "prompt-inject.md") {
      const reason = unsafeDeleteReason(overrideFp, guard);
      if (!reason || reason === "already-gone") remember(overrideFp);
    }
  } catch { /* 路径解析失败就当没有 */ }

  const root = updater.pluginRoot();
  if (shouldDeletePluginTree(root, dshHome)) rememberGuarded(root);

  return cleanup;
}

function unregisterProfiles(profiles) {
  const stripped = [];
  const errors = [];
  for (const p of profiles) {
    try {
      const pkg = readJson(p.pkgPath) || {};
      if (stripPluginFromPackage(pkg)) {
        writeJson(p.pkgPath, pkg);
        stripped.push(p.name);
      }
    } catch (e) {
      errors.push({ profile: p.name, error: String(e && e.message ? e.message : e) });
    }
  }
  return { stripped, errors };
}

export async function uninstallPurge() {
  const state = await core.gatherState();
  const applied = wasApplied(state);
  const dshHome = state.dsh_home || core.findDshHome();
  const report = {
    ok: true,
    applied,
    reverted: false,
    needRestart: true,
    patches: null,
    shim: null,
    flash: null,
    override: null,
    rules: null,
    profiles: [],
    cleanup: [],
    errors: [],
  };

  try {
    if (state.ai_base) {
      report.patches = await core.revertAll(state.ai_base);
      if (applied) report.reverted = true;
    }
  } catch (e) {
    report.errors.push(`revert patches: ${e.message || e}`);
  }
  if (applied && (report.patches?.errors?.length || report.errors.some((e) => /^revert patches:/.test(e)))) {
    report.ok = false;
    report.needRestart = false;
    report.cleanup = [];
    return report;
  }

  try {
    report.shim = await core.revertAllShims();
    if (state.shim_cmd === "patched" || state.shim_ps1 === "patched" || state.shim_bin === "patched") {
      report.reverted = true;
    }
  } catch (e) {
    report.errors.push(`revert shims: ${e.message || e}`);
  }

  try {
    report.flash = core.revertCmdFlash(state.ai_base, dshHome);
  } catch (e) {
    report.errors.push(`revert flash: ${e.message || e}`);
  }

  try {
    report.override = await removeOverride(dshHome);
  } catch (e) {
    report.errors.push(`remove override: ${e.message || e}`);
  }

  try {
    report.rules = await resetRules(dshHome);
  } catch (e) {
    report.errors.push(`reset rules: ${e.message || e}`);
  }


  const profiles = listInstalledProfiles(dshHome);
  report.profiles = profiles.map((p) => p.name);
  const unreg = unregisterProfiles(profiles);
  report.stripped = unreg.stripped;
  report.errors.push(...unreg.errors.map((x) => `${x.profile}: ${x.error}`));
  if (unreg.errors.length) {
    report.ok = false;
    report.needRestart = false;
    report.cleanup = [];
    report.drillGrantCleared = false;
    return report;
  }

  try {
    report.drillGrantCleared = clearDrillGrant(dshHome);
  } catch (e) {
    report.ok = false;
    report.needRestart = false;
    report.cleanup = [];
    report.errors.push(`clear drill grant: ${e.message || e}`);
    return report;
  }

  report.cleanup = collectCleanupDirs(profiles, dshHome);
  return report;
}

export function scheduleCleanupRestart(opts = {}) {
  hostctl.scheduleCleanupRestart(opts);
}

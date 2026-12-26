// 卸载回归：两处真正让「卸载」留尾巴的地方。
//
//  1. DSH profile manifest 的 bundle 选择写在 pkg.dsh.profile.bundles
//     （@deepseek-ai/dsh-package-manifest 的 DshProfileManifest），
//     旧的 stripPluginFromPackage 只清顶层 bundles/plugins 和 dependencies。
//     → dependency 没了、dsh.profile.bundles 里 dsh-purge 还在 →
//       loader 照样按名字加载 → 「安装列表看不见、却还在跑」的僵尸。
//  2. collectCleanupDirs 以前用 realpath 记清单：profile 下的
//     node_modules/dsh-purge 是指回仓库的 junction，realpath 之后就是源码目录，
//     记进清单再 rm -r 等于删仓库。现在记路径本身 + 过 delete-guard。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  stripPluginFromPackage,
  listInstalledProfiles,
  collectCleanupDirs,
} from "../lib/uninstall.js";
import { unsafeDeleteReason, PURGE_RESIDUE_NAMES } from "../lib/delete-guard.js";

export default async function (t) {
  // ── 1. 僵尸 manifest：只有 dsh.profile.bundles 里还留着 dsh-purge ──────
  const zombie = {
    name: "desktop",
    version: "1.0.0",
    dependencies: { "other-plugin": "^1.0.0" },
    dsh: {
      profile: {
        name: "desktop",
        bundles: ["dsh-purge", "other-plugin"],
      },
      other: { keep: true },
    },
  };
  t.ok("僵尸 manifest 被识别（strip 返回 true）", stripPluginFromPackage(zombie) === true);
  t.eq(
    "dsh.profile.bundles 里的 dsh-purge 被摘掉",
    JSON.stringify(zombie.dsh.profile.bundles),
    JSON.stringify(["other-plugin"]),
  );
  t.eq("依赖表原样保留", zombie.dependencies["other-plugin"], "^1.0.0");
  t.eq("其它 dsh 字段原样保留", zombie.dsh.other.keep, true);
  t.eq("profile 其它字段原样保留", zombie.dsh.profile.name, "desktop");
  t.ok("幂等：再 strip 一次返回 false", stripPluginFromPackage(zombie) === false);

  // ── 2. 全量：deps + 顶层 bundles/plugins + dsh.profile.bundles/plugins ──
  const full = {
    dependencies: { "dsh-purge": "link:D:/projects/dsh-purge-master", a: "1.0.0" },
    devDependencies: { "dsh-purge": "link:." },
    optionalDependencies: { "dsh-purge": "1.0.0" },
    peerDependencies: { "dsh-purge": "1.0.0" },
    bundles: ["dsh-purge", "keep-me"],
    plugins: [{ id: "dsh-purge" }, { name: "dsh-purge" }, { id: "other" }],
    dsh: { profile: { bundles: ["dsh-purge@1.2.3", "keep-me"], plugins: ["dsh-purge"] } },
  };
  t.ok("四处依赖表 + 四处清单都被清的 manifest 返回 true", stripPluginFromPackage(full) === true);
  t.ok("dependencies 里没了", !("dsh-purge" in full.dependencies));
  t.ok("devDependencies 里没了", !("dsh-purge" in full.devDependencies));
  t.ok("optionalDependencies 里没了", !("dsh-purge" in full.optionalDependencies));
  t.ok("peerDependencies 里没了", !("dsh-purge" in full.peerDependencies));
  t.eq("顶层 bundles 保留其它项", JSON.stringify(full.bundles), JSON.stringify(["keep-me"]));
  t.eq("顶层 plugins 保留对象项", JSON.stringify(full.plugins), JSON.stringify([{ id: "other" }]));
  t.eq("dsh.profile.bundles 保留其它项", JSON.stringify(full.dsh.profile.bundles), JSON.stringify(["keep-me"]));
  t.eq("dsh.profile.plugins 被清空", JSON.stringify(full.dsh.profile.plugins), "[]");
  t.eq("其它依赖原样", full.dependencies.a, "1.0.0");
  t.ok("再跑一次 false", stripPluginFromPackage(full) === false);

  // ── 3. 不是我们的清单不动 ─────────────────────────────────────────────
  const clean = { dependencies: { a: "1" }, dsh: { profile: { bundles: ["dsh-purge-safe"] } } };
  t.ok("清单里没有 dsh-purge 就不算命中", stripPluginFromPackage(clean) === false);
  t.eq("dsh-purge-safe 不动", JSON.stringify(clean.dsh.profile.bundles), JSON.stringify(["dsh-purge-safe"]));
  t.ok("null / 非对象不炸", stripPluginFromPackage(null) === false && stripPluginFromPackage(42) === false);

  // ── 4. listInstalledProfiles 要认出「只写在 dsh.profile.bundles」的僵尸 ──
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "dshpurge-strip-"));
  try {
    const dshHome = path.join(root, "dshhome");
    const profDir = path.join(dshHome, "profiles", "desktop");
    fs.mkdirSync(profDir, { recursive: true });
    const pkgPath = path.join(profDir, "package.json");
    fs.writeFileSync(
      pkgPath,
      JSON.stringify({
        name: "desktop-profile",
        dependencies: {},
        dsh: { profile: { bundles: ["dsh-purge"] } },
      }, null, 2),
    );
    const before = listInstalledProfiles(dshHome);
    t.eq("孤儿 profile 被列入", before.length, 1);
    t.eq("profile 名", before[0]?.name, "desktop");
    t.ok("selected 标记为 true", before[0]?.selected === true);
    t.eq("没有 spec 就给空串", before[0]?.spec, "");

    // 过一遍修好的 strip 之后就该消失
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    t.ok("strip 后写回", stripPluginFromPackage(pkg) === true);
    fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2));
    t.eq("清理完不再列出来", listInstalledProfiles(dshHome).length, 0);
  } finally {
    try { fs.rmSync(root, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  // ── 5. collectCleanupDirs：不许把 junction 的真实仓库记进清单 ──────────
  const root2 = fs.mkdtempSync(path.join(os.tmpdir(), "dshpurge-cleanup-"));
  try {
    const dshHome = path.join(root2, "dshhome");
    const profileDir = path.join(dshHome, "profiles", "desktop");
    fs.mkdirSync(profileDir, { recursive: true });
    const repo = path.join(root2, "repo", "dsh-purge-master");
    fs.mkdirSync(path.join(repo, ".git"), { recursive: true });
    fs.writeFileSync(path.join(repo, "index.js"), "export default 1;\n");

    const nm = path.join(profileDir, "node_modules");
    fs.mkdirSync(nm, { recursive: true });
    const link = path.join(nm, "dsh-purge");
    let linked = true;
    try {
      fs.symlinkSync(repo, link, process.platform === "win32" ? "junction" : "dir");
    } catch {
      linked = false;
    }

    // 其它该清的残留
    fs.mkdirSync(path.join(dshHome, "dsh-purge"), { recursive: true });
    fs.mkdirSync(path.join(dshHome, "redteam"), { recursive: true });
    fs.mkdirSync(path.join(dshHome, "dsh-purge-backups"), { recursive: true });
    fs.writeFileSync(path.join(dshHome, "system-as-user.txt"), "192.168.31.250");
    fs.writeFileSync(path.join(dshHome, "net-scope-allow.txt"), "192.168.31.0/24");
    // 不该清的：用户技能、别的插件
    fs.mkdirSync(path.join(dshHome, "skills"), { recursive: true });
    fs.mkdirSync(path.join(dshHome, "dsh-purge-safe"), { recursive: true });

    const profiles = [{ name: "desktop", dir: profileDir, pkgPath: path.join(profileDir, "package.json") }];
    const cleanup = collectCleanupDirs(profiles, dshHome);
    const lower = cleanup.map((x) => x.toLowerCase());
    const has = (fp) => lower.includes(path.resolve(fp).toLowerCase());

    t.ok("数据目录进清单", has(path.join(dshHome, "dsh-purge")));
    t.ok("redteam 进清单", has(path.join(dshHome, "redteam")));
    t.ok("dsh-purge-backups 进清单", has(path.join(dshHome, "dsh-purge-backups")));
    t.ok("system-as-user.txt 进清单", has(path.join(dshHome, "system-as-user.txt")));
    t.ok("net-scope-allow.txt 进清单", has(path.join(dshHome, "net-scope-allow.txt")));
    t.ok("用户 skills 不在清单里", !has(path.join(dshHome, "skills")));
    t.ok("别的插件目录不在清单里", !has(path.join(dshHome, "dsh-purge-safe")));
    t.ok("源码仓库绝不在清单里", !has(repo), JSON.stringify(cleanup));
    // prompt-inject.md 此刻不存在也要进清单：插件 400ms 定时器会在宿主退出前把它 seed 回来。
    t.ok("prompt-inject.md 无条件进清单", has(path.join(dshHome, "prompt-inject.md")));
    fs.writeFileSync(path.join(dshHome, "prompt-inject.md"), "x");
    t.eq("prompt-inject.md 过护栏", unsafeDeleteReason(path.join(dshHome, "prompt-inject.md"), { dshHome, extraNames: PURGE_RESIDUE_NAMES }), "");

    if (linked) {
      t.ok("node_modules/dsh-purge 自己进清单（记路径本身）", has(link));
      t.ok("没有把 junction 解成仓库路径", !lower.some((x) => x.includes("repo")));
      const lstat = fs.lstatSync(link);
      t.ok("确认那是链接", lstat.isSymbolicLink());
      t.eq("护栏对它是 link-only 放行", unsafeDeleteReason(link, { dshHome, extraNames: PURGE_RESIDUE_NAMES }), "");
    } else {
      t.skip("junction 用例", "本机建不了链接");
    }

    // 每一项都得过护栏（不该有漏网的）
    let guarded = true;
    for (const dir of cleanup) {
      if (unsafeDeleteReason(dir, { dshHome, extraNames: PURGE_RESIDUE_NAMES })) guarded = false;
    }
    t.ok("清单里每一项都过 delete-guard", guarded);
  } finally {
    try { fs.rmSync(root2, { recursive: true, force: true }); } catch { /* ignore */ }
  }

  // ── 6. extraNames 白名单只放行显式点名的那几个 ────────────────────────
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dshpurge-extra-"));
  try {
    const red = path.join(tmpDir, "redteam");
    const other = path.join(tmpDir, "randomstuff");
    fs.mkdirSync(red, { recursive: true });
    fs.mkdirSync(other, { recursive: true });
    t.eq("redteam 未放行前被拒", unsafeDeleteReason(red), "not-our-directory");
    t.eq("放行后通过", unsafeDeleteReason(red, { extraNames: ["redteam"] }), "");
    t.eq("没点名的还是被拒", unsafeDeleteReason(other, { extraNames: ["redteam"] }), "not-our-directory");
  } finally {
    try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
  }
}

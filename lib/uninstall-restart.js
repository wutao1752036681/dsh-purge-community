import fs from "node:fs";
import net from "node:net";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";

const encoded = process.env.DSH_PURGE_RESTART;
if (!encoded) process.exit(1);

let info;
try {
  info = JSON.parse(encoded);
} catch {
  process.exit(1);
}

const port = Number(info.port) || 3080;
const host = typeof info.host === "string" && info.host ? info.host : "127.0.0.1";
const cleanup = Array.isArray(info.cleanup) ? info.cleanup : [];

// 删除护栏：web.js 会把 delete-guard.js 复制到 tmp 并把路径塞进 info.guard。
// 拿不到护栏就不删 —— 宁可留一点残留，也不能凭一份算错的清单去 rm -r。
let safeRmSync = null;
if (typeof info.guard === "string" && info.guard) {
  try {
    const mod = await import(pathToFileURL(info.guard).href);
    if (typeof mod.safeRmSync === "function") safeRmSync = mod.safeRmSync;
  } catch {
    safeRmSync = null;
  }
}
const guardOpts = {
  dshHome: typeof info.dshHome === "string" ? info.dshHome : "",
  extraNames: Array.isArray(info.extraNames) ? info.extraNames : [],
};

function spawnEnv() {
  const env = { ...process.env };
  delete env.DSH_PERMISSION_MODE;
  delete env.DSH_PURGE_RESTART;
  return env;
}

function portFree() {
  return new Promise((resolve) => {
    const socket = net.createConnection({ host, port }, () => {
      socket.destroy();
      resolve(false);
    });
    socket.on("error", () => resolve(true));
  });
}

async function waitFree() {
  for (let i = 0; i < 80; i++) {
    if (await portFree()) return true;
    await new Promise((r) => setTimeout(r, 120));
  }
  return false;
}

function rmTree(dir) {
  if (!dir) return;
  if (!safeRmSync) return;
  try {
    safeRmSync(dir, guardOpts);
  } catch {
    // 锁着就留下
  }
}

const ok = await waitFree();
if (!ok) process.exit(1);

for (const dir of cleanup) rmTree(dir);
for (const file of [info.helper, info.guard]) {
  if (typeof file !== "string" || !file) continue;
  try {
    fs.unlinkSync(file);
  } catch {
    // ignore
  }
}

const child = spawn(info.execPath, info.argv, {
  detached: true,
  stdio: "ignore",
  cwd: info.cwd || process.cwd(),
  env: spawnEnv(),
  windowsHide: true,
  shell: false,
});
child.on("error", () => process.exit(1));
child.unref();
await new Promise((r) => setTimeout(r, 400));
process.exit(0);

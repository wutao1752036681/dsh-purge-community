// lib/surface-http.js — surface 控制面的 HTTP UI + JSON API。
//   GET  /dsh-purge/surface                 单页控制台（surface-ui.html）
//   GET  /dsh-purge/surface/api/state       {policy, catalog, last, paths}
//   POST /dsh-purge/surface/api/policy      {policy} → 校验 + 写 surface-policy.json → 返回保存后的 policy
// 路由走 index.js 的 registerRoute（带 allowPluginRequest 同源守卫）；本模块无宿主依赖。

import fs from "node:fs";
import * as ctl from "./surface-control.js";

const PREFIX = "/dsh-purge/surface";

function send(res, status, type, body) {
  try {
    res.writeHead(status, { "content-type": type, "cache-control": "no-store" });
    res.end(body);
  } catch { /* 连接已断 */ }
}
function sendJson(res, status, obj) { send(res, status, "application/json; charset=utf-8", JSON.stringify(obj)); }

async function readBody(request, maxBytes = 512 * 1024) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += buf.length;
    if (size > maxBytes) throw new Error("request body too large");
    chunks.push(buf);
  }
  return Buffer.concat(chunks).toString("utf8");
}

function readJsonFile(file) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return null; }
}

/** 把用户提交的 policy 规整成合法形状；非法处返回 error。 */
export function validatePolicy(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return { ok: false, error: "policy must be an object" };
  const p = { version: 1, enabled: input.enabled === true, maxVisibleTools: 20, scopes: {}, plugins: {} };
  const mv = Number(input.maxVisibleTools);
  if (Number.isFinite(mv) && mv > 0) p.maxVisibleTools = Math.floor(mv);
  if (input.scopes !== undefined) {
    if (!input.scopes || typeof input.scopes !== "object" || Array.isArray(input.scopes)) return { ok: false, error: "scopes must be an object" };
    for (const [name, def] of Object.entries(input.scopes)) {
      if (!/^[\w.-]+$/.test(name)) return { ok: false, error: "bad scope name: " + name };
      const m = (def && def.match) || {};
      const out = {};
      if (Array.isArray(m.preset)) out.preset = m.preset.map(String).filter(Boolean);
      if (Array.isArray(m.commands)) out.commands = m.commands.map(String).filter(Boolean);
      if (Array.isArray(m.keywords)) out.keywords = m.keywords.map(String).filter(Boolean);
      if (m.always === true) out.always = true;
      p.scopes[name] = { match: out };
    }
  }
  if (input.plugins !== undefined) {
    if (!input.plugins || typeof input.plugins !== "object" || Array.isArray(input.plugins)) return { ok: false, error: "plugins must be an object" };
    for (const [id, entry] of Object.entries(input.plugins)) {
      if (!id.trim()) return { ok: false, error: "empty plugin id" };
      const e = entry && typeof entry === "object" ? entry : {};
      const mode = e.mode === undefined ? "keep" : String(e.mode);
      if (!ctl.SURFACE_MODES.includes(mode)) return { ok: false, error: "plugin " + id + ": bad mode " + mode };
      const out = { mode };
      for (const k of ["scopes", "tools", "sections"]) {
        if (Array.isArray(e[k])) out[k] = e[k].map(String).filter(Boolean);
      }
      p.plugins[id] = out;
    }
  }
  return { ok: true, policy: p };
}

function makeHandler(getHome) {
  return async function handle(request, response) {
    const home = getHome();
    let pathname = "/"; let method = String(request.method || "GET").toUpperCase();
    try { pathname = new URL(request.url, "http://local").pathname; } catch { /* keep */ }
    let tail = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : pathname;
    if (!tail) tail = "/";

    if (method === "GET" && (tail === "/" || tail === "/index.html")) {
      try {
        const html = fs.readFileSync(new URL("./surface-ui.html", import.meta.url));
        send(response, 200, "text/html; charset=utf-8", html);
      } catch (e) { send(response, 500, "text/plain; charset=utf-8", "surface-ui.html missing: " + String(e && e.message || e)); }
      return;
    }
    if (method === "GET" && tail === "/api/state") {
      const policy = ctl.readPolicy(home);
      const catalog = readJsonFile(ctl.catalogPath(home));
      let discovered = [];
      try { discovered = ctl.discoverPlugins(home, catalog || undefined); } catch { /* discovery 失败不阻塞状态页 */ }
      sendJson(response, 200, {
        ok: true,
        policy,
        catalog,
        discovered,
        last: readJsonFile(ctl.lastPath(home)),
        paths: { policy: ctl.policyPath(home), catalog: ctl.catalogPath(home), last: ctl.lastPath(home), trace: ctl.tracePath(home) },
      });
      return;
    }
    if (method === "POST" && tail === "/api/policy") {
      let body;
      try { body = JSON.parse(await readBody(request)); } catch (e) { sendJson(response, 400, { ok: false, error: "invalid JSON: " + String(e && e.message || e) }); return; }
      const candidate = body && body.policy !== undefined ? body.policy : body;
      const v = validatePolicy(candidate);
      if (!v.ok) { sendJson(response, 400, { ok: false, error: v.error }); return; }
      try { ctl.writePolicy(home, v.policy); } catch (e) { sendJson(response, 500, { ok: false, error: "write failed: " + String(e && e.message || e) }); return; }
      sendJson(response, 200, { ok: true, policy: v.policy, last: readJsonFile(ctl.lastPath(home)) });
      return;
    }
    sendJson(response, 404, { ok: false, error: "not found: " + tail });
  };
}

/**
 * 注册 /dsh-purge/surface 前缀路由。返回 disposer。
 * @param {{register: Function}} webServer
 * @param {(spec: object) => Function} register   index.js 的 registerRoute（带同源守卫）
 * @param {() => string} getHome
 */
export function installSurfaceHttp(webServer, register, getHome) {
  if (!webServer || typeof webServer.register !== "function") return () => {};
  const handler = makeHandler(getHome || (() => process.env.DSH_HOME || ""));
  let stop = null;
  try {
    const spec = { kind: "prefix", path: PREFIX, handler };
    stop = typeof register === "function" ? register(spec) : webServer.register(spec);
  } catch (e) {
    try { console.warn("[dsh-purge] surface route:", String(e && e.message || e)); } catch { /* ignore */ }
    return () => {};
  }
  return () => { try { stop && stop(); } catch { /* ignore */ } };
}

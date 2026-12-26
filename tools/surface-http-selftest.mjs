#!/usr/bin/env node
// tools/surface-http-selftest.mjs — 离线自测 surface HTTP UI/API（合成 webServer + 临时 DSH_HOME）。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import http from "node:http";
import { installSurfaceHttp, validatePolicy } from "../lib/surface-http.js";
import * as ctl from "../lib/surface-control.js";

const home = path.join(os.tmpdir(), "dsh-purge-surface-http-selftest");
fs.rmSync(home, { recursive: true, force: true });
fs.mkdirSync(path.join(home, "dsh-purge"), { recursive: true });

let captured = null;
const fakeWs = { register(spec) { captured = spec; return () => { captured = null; }; } };
const dispose = installSurfaceHttp(fakeWs, null, () => home);
if (!captured) { console.error("route not registered"); process.exit(1); }

const server = http.createServer((req, res) => captured.handler(req, res));
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}/dsh-purge/surface`;

let pass = 0, fail = 0;
function check(name, cond, extra) { if (cond) { pass++; console.log("PASS  " + name + (extra ? "  " + extra : "")); } else { fail++; console.log("FAIL  " + name + "  " + (extra || "")); } }

// 1) HTML page
let r = await fetch(base); let t = await r.text();
check("GET / → 200 html", r.status === 200 && (r.headers.get("content-type") || "").includes("text/html"));
check("html has UI markers", t.includes("Surface 控制面") && t.includes("/dsh-purge/surface/api/") && t.includes('api("policy"'));
// 2) state (no policy yet)
r = await fetch(base + "/api/state"); let j = await r.json();
check("GET api/state before policy", r.status === 200 && j.ok === true && j.policy.enabled === false);
// 3) save policy
const policy = { version: 1, enabled: true, maxVisibleTools: 20, scopes: { desktop: { match: { commands: ["/cua"], keywords: ["截图"] } }, inventory: { match: { keywords: ["哪些可以做"] } } }, plugins: { "dsh-cua": { mode: "lazy", scopes: ["desktop"], tools: ["cua*"], sections: ["computer-use:dsh-cua"] }, "*": { mode: "schema-only", tools: ["*"], sections: ["tool:*"] } } };
r = await fetch(base + "/api/policy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ policy }) });
j = await r.json();
check("POST api/policy saves", r.status === 200 && j.ok === true && j.policy.enabled === true && j.policy.plugins["dsh-cua"].mode === "lazy", "saved=" + JSON.stringify(j.policy && Object.keys(j.policy.plugins)));
const onDisk = ctl.readPolicy(home);
check("policy written to disk & readable by control plane", onDisk.enabled === true && onDisk.plugins["*"].mode === "schema-only");
// 4) invalid
r = await fetch(base + "/api/policy", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ policy: { enabled: true, plugins: { x: { mode: "bogus" } } } }) });
j = await r.json();
check("invalid mode rejected with 400", r.status === 400 && j.ok === false, j.error);
r = await fetch(base + "/api/policy", { method: "POST", headers: { "content-type": "application/json" }, body: "not json" });
check("bad JSON rejected with 400", r.status === 400);
// 5) 404
r = await fetch(base + "/api/nope"); check("unknown api → 404", r.status === 404);
// 6) method guard
r = await fetch(base + "/api/state", { method: "DELETE" }); check("DELETE state → 404/405", r.status === 404 || r.status === 405);
// 7) validatePolicy strips junk
const v = validatePolicy({ enabled: "yes", scopes: {}, plugins: {} });
check("validatePolicy: enabled must be boolean true", v.ok === true && v.policy.enabled === false);
const v2 = validatePolicy({ scopes: { "bad name": { match: {} } } });
check("validatePolicy: bad scope name rejected", v2.ok === false);

// 8) the saved policy drives the control plane: inventory turn → cua guidance/tools dropped
ctl.noteUserText("哪些可以做 哪些不可以");
const assembled = { sections: [ { name: "dsh-purge", text: "<project_instructions>x</project_instructions>" }, { name: "computer-use:dsh-cua", text: "Use cua..." }, { name: "tool:pwsh", text: "Non-zero exits..." } ], tools: [ { name: "pwsh" }, { name: "cua.click" } ] };
const out = ctl.filterAssembled(assembled, { dshHome: home, preset: "standard" });
check("UI-saved policy takes effect (inventory)", out.tools.map((x) => x.name).join(",") === "pwsh" && !out.sections.some((s) => s.name === "computer-use:dsh-cua"));

dispose();
check("dispose unregisters", captured === null);
server.close();
console.log("\n" + (fail === 0 ? "ALL PASS" : "FAILURES") + "  pass=" + pass + " fail=" + fail);
process.exit(fail === 0 ? 0 : 1);

// Pulsus Explore has no sign-in and no forms, so the security check is of its
// public surface: the one API (/data/brazil, a static, machine-readable copy
// of the Brazil layers) and how the site answers odd requests. LOCAL ONLY: it
// starts `next start` on this machine from `npm run build`; it never touches
// the live site.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const PORT = Number(process.env.SEC_PORT || 47591);
const BASE = `http://127.0.0.1:${PORT}`;
let server;

before(async () => {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT), "-H", "127.0.0.1"], {
    cwd: ROOT, env: { ...process.env, NODE_ENV: "production", NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore",
  });
  const until = Date.now() + 60_000;
  for (;;) {
    try { if ((await fetch(`${BASE}/robots.txt`)).ok) break; } catch { /* starting */ }
    if (Date.now() > until) throw new Error("next start did not come up (run npm run build first)");
    await new Promise((r) => setTimeout(r, 300));
  }
});
after(() => server?.kill("SIGTERM"));

const get = async (path, init) => {
  const r = await fetch(BASE + path, { redirect: "manual", ...init });
  return { status: r.status, headers: r.headers, text: await r.text() };
};
const isStack = (t) => /\n\s+at\s|node_modules\/|\.tsx?:\d+:\d+|TypeError|ReferenceError/.test(t);

test("the Brazil data API answers GET with the anonymous published layers and their licence", async () => {
  const r = await get("/data/brazil");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-type") ?? "", /application\/json/);
  const j = JSON.parse(r.text);
  assert.match(j.licence.terms, /Open Database License/);
  assert.equal(j.layers.length, 2);
  // The same answer whatever is added to the request: no parameter reaches it.
  for (const q of ["?layer=../../package.json", "?__proto__[x]=1", "?callback=alert(1)", "?format=csv"]) {
    const x = await get(`/data/brazil${q}`);
    assert.equal(x.status, 200);
    assert.equal(x.text, r.text, q);
  }
});

test("the data API only reads: other methods are refused without a server error", async () => {
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    const r = await get("/data/brazil", { method, headers: { "content-type": "application/json" }, body: "{}" });
    assert.ok(r.status >= 400 && r.status < 500, `${method}: ${r.status}`);
    assert.ok(!isStack(r.text), `${method}: stack trace`);
  }
});

test("path tricks never reach the source, the build or environment files", async () => {
  for (const p of ["/data/../package.json", "/data/brazil/..%2f..%2fpackage.json", "/%2e%2e/%2e%2e/package.json", "/.env", "/.env.local", "/.git/config", "/next.config.mjs", "/lib/atlas/data/br-banks.json", "/_next/../package.json", "/.next/BUILD_ID"]) {
    const r = await get(p);
    assert.ok(r.status === 404 || r.status === 400 || (r.status >= 300 && r.status < 400), `${p}: ${r.status}`);
    assert.ok(!/"dependencies"|\[core\]|NEXT_PUBLIC|"scripts"/.test(r.text), `${p} leaked a file`);
    assert.ok(!isStack(r.text), `${p}: stack trace`);
  }
});

test("pages ignore what is put in the address: no reflected markup", async () => {
  const evil = encodeURIComponent('"><script>alert(1)</script>');
  for (const p of [`/?q=${evil}`, `/methodology?x=${evil}`, `/${evil}`]) {
    const r = await get(p);
    assert.ok(!r.text.includes("<script>alert(1)</script>"), `${p} reflected the input`);
    assert.ok(!isStack(r.text), `${p}: stack trace`);
  }
});

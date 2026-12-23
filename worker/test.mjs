// Cross-platform unit + workerd (wrangler unstable_dev) integration tests for the portfolio Worker.
// Run from worker/: node test.mjs
import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath, pathToFileURL } from "node:url";
import worker from "./src/index.js";

const WORKER_DIR = fileURLToPath(new URL(".", import.meta.url));
const WRANGLER_TOML_PATH = join(WORKER_DIR, "wrangler.toml");
const WORKER_ENTRY_PATH = join(WORKER_DIR, "src", "index.js");
const SCHEMA_PATH = join(WORKER_DIR, "schema.sql");

const OK_ORIGIN = "https://www.diwakaryadav.com.np";
const BAD_ORIGIN = "https://evil.example";
const ADMIN_TOKEN = "test-admin-token";
const ADMIN = { Authorization: `Bearer ${ADMIN_TOKEN}` };
const TURNSTILE_TEST_SECRET = "1x0000000000000000000000000000000AA";
const SCHEMA_SQL = readFileSync(new URL("./schema.sql", import.meta.url), "utf8");

let failed = 0;
const check = (label, pass, detail = "") => {
  console.log(`${pass ? "PASS" : "FAIL"}  ${label}${pass ? "" : `  -> ${detail}`}`);
  if (!pass) failed++;
};

// Minimal D1 adapter backed by Node's built-in node:sqlite DatabaseSync.
function createD1Shim() {
  const db = new DatabaseSync(":memory:");
  db.exec(SCHEMA_SQL);

  function wrapStatement(sql, params = []) {
    return {
      bind(...args) {
        return wrapStatement(sql, args);
      },
      async first() {
        const stmt = db.prepare(sql);
        const row = stmt.get(...params);
        return row ?? null;
      },
      async all() {
        const stmt = db.prepare(sql);
        const results = stmt.all(...params);
        return { success: true, results };
      },
      async run() {
        const stmt = db.prepare(sql);
        const info = stmt.run(...params);
        return { success: true, meta: { changes: info.changes, last_row_id: Number(info.lastInsertRowid || 0) } };
      },
      _exec() {
        const stmt = db.prepare(sql);
        return stmt.run(...params);
      },
    };
  }

  return {
    raw: db,
    prepare(sql) {
      return wrapStatement(sql);
    },
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const out = statements.map((s) => {
          const info = s._exec();
          return { success: true, meta: { changes: info.changes } };
        });
        db.exec("COMMIT");
        return out;
      } catch (err) {
        db.exec("ROLLBACK");
        throw err;
      }
    },
  };
}

function makeEnv(db, overrides = {}) {
  return {
    DB: db,
    ALLOWED_ORIGINS: "https://www.diwakaryadav.com.np,https://diwakaryadav.com.np,https://www.os.diwakaryadav.com.np,https://os.diwakaryadav.com.np",
    ADMIN_TOKEN,
    TURNSTILE_SECRET: TURNSTILE_TEST_SECRET,
    IP_SALT: "test-salt",
    ...overrides,
  };
}

function makeCtx() {
  const pending = [];
  return {
    waitUntil(p) {
      pending.push(Promise.resolve(p));
    },
    async flush() {
      await Promise.allSettled(pending);
    },
  };
}

async function runUnitTests() {
  console.log("--- Unit & Security Tests (in-process D1 sqlite) ---");
  const realFetch = globalThis.fetch;

  try {
    // 1. Unset ADMIN_TOKEN fails closed (never matches "Bearer undefined") & timingSafeEqual handles differing lengths.
    {
      const db = createD1Shim();
      const envNoToken = makeEnv(db, { ADMIN_TOKEN: undefined });
      const r1 = await worker.fetch(new Request("https://sub.test/subscribers", { headers: { Authorization: "Bearer undefined" } }), envNoToken, makeCtx());
      check("unset ADMIN_TOKEN rejects Bearer undefined with 401", r1.status === 401);

      const envEmptyToken = makeEnv(db, { ADMIN_TOKEN: "" });
      const r2 = await worker.fetch(new Request("https://sub.test/messages", { headers: { Authorization: "Bearer " } }), envEmptyToken, makeCtx());
      check("empty ADMIN_TOKEN rejects with 401", r2.status === 401);

      const envWithToken = makeEnv(db);
      const r3 = await worker.fetch(new Request("https://sub.test/stats", { headers: { Authorization: "Bearer short" } }), envWithToken, makeCtx());
      check("mismatched token length rejects with 401", r3.status === 401);
      const r4 = await worker.fetch(new Request("https://sub.test/stats", { headers: ADMIN }), envWithToken, makeCtx());
      check("valid ADMIN_TOKEN returns 200", r4.status === 200);
    }

    // 2. Unset ALLOWED_ORIGINS does not throw 500 in corsHeaders().
    {
      const db = createD1Shim();
      const envNoOrigins = makeEnv(db, { ALLOWED_ORIGINS: undefined });
      const r1 = await worker.fetch(
        new Request("https://sub.test/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: OK_ORIGIN },
          body: JSON.stringify({ name: "Test", email: "t@example.com", turnstile: "tok" }),
        }),
        envNoOrigins,
        makeCtx(),
      );
      check("unset ALLOWED_ORIGINS fails closed with 403 instead of 500", r1.status === 403);
    }

    // 3. Turnstile failure handling: !res.ok, non-JSON, timeout/network error, missing secret.
    {
      const db = createD1Shim();
      const env = makeEnv(db);
      const makeSubReq = () =>
        new Request("https://sub.test/subscribe", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: OK_ORIGIN, "CF-Connecting-IP": "1.2.3.4" },
          body: JSON.stringify({ name: "Test", email: "t@example.com", turnstile: "tok" }),
        });

      globalThis.fetch = async () => new Response("Bad Gateway", { status: 502 });
      const r1 = await worker.fetch(makeSubReq(), env, makeCtx());
      check("Turnstile non-OK HTTP returns 400 captcha (not 500)", r1.status === 400 && (await r1.json()).error === "captcha");

      globalThis.fetch = async () => new Response("<html>not json</html>", { status: 200 });
      const r2 = await worker.fetch(makeSubReq(), env, makeCtx());
      check("Turnstile non-JSON returns 400 captcha (not 500)", r2.status === 400 && (await r2.json()).error === "captcha");

      globalThis.fetch = async () => {
        throw new DOMException("The operation timed out", "TimeoutError");
      };
      const r3 = await worker.fetch(makeSubReq(), env, makeCtx());
      check("Turnstile fetch timeout/error returns 400 captcha (not 500)", r3.status === 400 && (await r3.json()).error === "captcha");

      const r4 = await worker.fetch(makeSubReq(), makeEnv(db, { TURNSTILE_SECRET: "" }), makeCtx());
      check("missing TURNSTILE_SECRET fails closed with 400 captcha", r4.status === 400);
    }

    // 4. Missing CF-Connecting-IP does not collapse callers into a shared abuse bucket.
    {
      const db = createD1Shim();
      const limiterCalls = [];
      const env = makeEnv(db, {
        HIT_LIMITER: {
          async limit(arg) {
            limiterCalls.push(arg.key);
            return { success: true };
          },
        },
      });
      globalThis.fetch = async () => new Response(JSON.stringify({ success: true }), { status: 200 });

      let any429 = false;
      for (let i = 0; i < 7; i++) {
        const res = await worker.fetch(
          new Request("https://sub.test/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: OK_ORIGIN },
            body: JSON.stringify({ name: "User", email: `noip${i}@example.com`, turnstile: "tok" }),
          }),
          env,
          makeCtx(),
        );
        if (res.status === 429) any429 = true;
      }
      check("missing CF-Connecting-IP callers do not share a 429 bucket on /subscribe", !any429);

      await worker.fetch(
        new Request("https://sub.test/hit", {
          method: "POST",
          headers: { "Content-Type": "text/plain", Origin: OK_ORIGIN },
          body: JSON.stringify({ path: "/" }),
        }),
        env,
        makeCtx(),
      );
      check("missing CF-Connecting-IP does not pass empty key to HIT_LIMITER", limiterCalls.length === 0);

      let sameIpLimited = false;
      for (let i = 0; i < 7; i++) {
        const res = await worker.fetch(
          new Request("https://sub.test/subscribe", {
            method: "POST",
            headers: { "Content-Type": "application/json", Origin: OK_ORIGIN, "CF-Connecting-IP": "9.9.9.9" },
            body: JSON.stringify({ name: "User", email: `sameip${i}@example.com`, turnstile: "tok" }),
          }),
          env,
          makeCtx(),
        );
        if (res.status === 429) sameIpLimited = true;
      }
      check("same CF-Connecting-IP still enforces 5/hr rate limit", sameIpLimited);
    }

    // 5. NTFY_TOPIC trim and validation.
    {
      const db = createD1Shim();
      const ntfyCalls = [];
      globalThis.fetch = async (url) => {
        if (String(url).startsWith("https://ntfy.sh/")) {
          ntfyCalls.push(String(url));
          return new Response("ok", { status: 200 });
        }
        return new Response(JSON.stringify({ success: true }), { status: 200 });
      };

      const ctx1 = makeCtx();
      await worker.fetch(
        new Request("https://sub.test/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: OK_ORIGIN, "CF-Connecting-IP": "2.2.2.2" },
          body: JSON.stringify({ source: "os-note", message: "Hi", turnstile: "tok" }),
        }),
        makeEnv(db, { NTFY_TOPIC: "bad/topic?x=1" }),
        ctx1,
      );
      await ctx1.flush();
      check("invalid NTFY_TOPIC does not call ntfy.sh", ntfyCalls.length === 0, JSON.stringify(ntfyCalls));

      const ctx2 = makeCtx();
      await worker.fetch(
        new Request("https://sub.test/contact", {
          method: "POST",
          headers: { "Content-Type": "application/json", Origin: OK_ORIGIN, "CF-Connecting-IP": "2.2.2.3" },
          body: JSON.stringify({ source: "os-note", message: "Hi", turnstile: "tok" }),
        }),
        makeEnv(db, { NTFY_TOPIC: "  clean_topic-9  \n" }),
        ctx2,
      );
      await ctx2.flush();
      check("valid NTFY_TOPIC is trimmed before calling ntfy.sh", ntfyCalls[0] === "https://ntfy.sh/clean_topic-9", JSON.stringify(ntfyCalls));
    }

    // 6. listSubscribers() pagination (limit/offset + total + max 1000 clamp).
    {
      const db = createD1Shim();
      const env = makeEnv(db);
      for (let i = 1; i <= 5; i++) {
        db.raw
          .prepare("INSERT INTO subscribers (email, name, source, ip_hash, unsub_token, created_at) VALUES (?, ?, ?, ?, ?, ?)")
          .run(`u${i}@example.com`, `User ${i}`, "/blog/", "hash", `tok-${i}`, 1000 + i);
      }
      const res = await worker.fetch(new Request("https://sub.test/subscribers?limit=2&offset=1", { headers: ADMIN }), env, makeCtx());
      const body = await res.json();
      check(
        "listSubscribers paginates with limit/offset and total count",
        body.total === 5 && body.count === 2 && body.limit === 2 && body.offset === 1 && body.subscribers[0].email === "u4@example.com",
        JSON.stringify(body),
      );
      const clamped = await (await worker.fetch(new Request("https://sub.test/subscribers?limit=5000", { headers: ADMIN }), env, makeCtx())).json();
      check("listSubscribers clamps limit to 1000", clamped.limit === 1000 && clamped.count === 5);
    }

    // 7. MAX_HIT_ROWS_PER_DAY (2000) collapses path to "/other" as well as source/medium/campaign.
    {
      const db = createD1Shim();
      const env = makeEnv(db);
      const today = new Date().toISOString().slice(0, 10);
      db.raw.exec("BEGIN");
      const ins = db.raw.prepare("INSERT INTO hits (day, host, source, medium, campaign, path, n) VALUES (?, 'site', 'direct', 'none', '', ?, 1)");
      for (let i = 0; i < 2000; i++) ins.run(today, `/p-${i}`);
      db.raw.exec("COMMIT");

      const h1 = await worker.fetch(
        new Request("https://sub.test/hit", {
          method: "POST",
          headers: { "Content-Type": "text/plain", Origin: OK_ORIGIN },
          body: JSON.stringify({ source: "spam1", medium: "c1", campaign: "camp1", path: "/random-flood-1" }),
        }),
        env,
        makeCtx(),
      );
      const h2 = await worker.fetch(
        new Request("https://sub.test/hit", {
          method: "POST",
          headers: { "Content-Type": "text/plain", Origin: OK_ORIGIN },
          body: JSON.stringify({ source: "spam2", medium: "c2", campaign: "camp2", path: "/random-flood-2" }),
        }),
        env,
        makeCtx(),
      );
      const countRow = db.raw.prepare("SELECT COUNT(*) AS c FROM hits WHERE day = ?").get(today);
      const otherRow = db.raw.prepare("SELECT source, medium, campaign, path, n FROM hits WHERE day = ? AND path = '/other'").get(today);
      check(
        "MAX_HIT_ROWS_PER_DAY collapses path to /other and bounds daily rows",
        h1.status === 204 &&
          h2.status === 204 &&
          countRow.c === 2001 &&
          otherRow?.source === "other" &&
          otherRow?.medium === "other" &&
          otherRow?.campaign === "" &&
          otherRow?.n === 2,
        JSON.stringify({ countRow, otherRow }),
      );
    }
  } finally {
    globalThis.fetch = realFetch;
  }
}

function resolveWranglerPackage() {
  const require = createRequire(import.meta.url);
  try {
    const pkgPath = require.resolve("wrangler/package.json");
    return { pkgDir: dirname(pkgPath), entryPath: require.resolve("wrangler") };
  } catch {
    // Also check global npm root if wrangler is installed globally.
  }
  try {
    const npmBin = process.platform === "win32" ? "npm.cmd" : "npm";
    const globalRoot = execFileSync(npmBin, ["root", "-g"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      shell: process.platform === "win32",
      timeout: 5000,
    }).trim();
    const pkgDir = join(globalRoot, "wrangler");
    const pkgJson = join(pkgDir, "package.json");
    if (existsSync(pkgJson)) {
      const pkg = JSON.parse(readFileSync(pkgJson, "utf8"));
      return { pkgDir, entryPath: join(pkgDir, pkg.main || "wrangler-dist/cli.js") };
    }
  } catch {
    // Not installed globally either.
  }
  return null;
}

async function startDevWorker(wranglerMod, persist) {
  const { unstable_dev, unstable_getDevCompatibilityDate } = wranglerMod;
  const maxSupportedDate = typeof unstable_getDevCompatibilityDate === "function" ? unstable_getDevCompatibilityDate() : null;
  const tomlMatch = readFileSync(WRANGLER_TOML_PATH, "utf8").match(/compatibility_date\s*=\s*"(\d{4}-\d{2}-\d{2})"/);
  const tomlDate = tomlMatch?.[1];
  const compatibilityDate = maxSupportedDate && tomlDate && tomlDate > maxSupportedDate ? maxSupportedDate : undefined;

  return unstable_dev(WORKER_ENTRY_PATH, {
    config: WRANGLER_TOML_PATH,
    ...(compatibilityDate ? { compatibilityDate } : {}),
    persistTo: persist,
    vars: {
      ADMIN_TOKEN,
      TURNSTILE_SECRET: TURNSTILE_TEST_SECRET,
      IP_SALT: "test-salt",
    },
    experimental: { disableExperimentalWarning: true },
    logLevel: "error",
  });
}

async function runWranglerIntegrationTests() {
  if (process.argv.includes("--unit")) return;
  console.log("\n--- Workerd (wrangler unstable_dev) Integration Tests ---");
  const wranglerLoc = resolveWranglerPackage();
  if (!wranglerLoc) {
    console.log("SKIP  wrangler package not found; skipped live workerd integration tests");
    return;
  }

  const wranglerBin = join(wranglerLoc.pkgDir, "bin", "wrangler.js");
  const wranglerMod = await import(pathToFileURL(wranglerLoc.entryPath).href);
  const persist = mkdtempSync(join(tmpdir(), "subscribe-test-"));

  const runWranglerD1 = (args) =>
    execFileSync(
      process.execPath,
      [wranglerBin, "d1", "execute", "diwakar-subscribers", "--local", "--config", WRANGLER_TOML_PATH, "--persist-to", persist, ...args],
      {
        stdio: "pipe",
        encoding: "utf8",
      },
    );

  runWranglerD1([`--file=${SCHEMA_PATH}`]);

  let devWorker;
  try {
    devWorker = await startDevWorker(wranglerMod, persist);
    const BASE = `http://${devWorker.address}:${devWorker.port}`;

    const post = (body, origin = OK_ORIGIN, extraHeaders = {}) =>
      fetch(`${BASE}/subscribe`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin, ...extraHeaders },
        body: JSON.stringify(body),
      });
    const good = (email, extra = {}) => ({ name: "Asha", email, source: "/blog/test/", turnstile: "token", ...extra });
    const admin = async (query = "") => (await fetch(`${BASE}/subscribers${query}`, { headers: ADMIN })).json();

    let res = await fetch(`${BASE}/subscribe`, { method: "OPTIONS", headers: { Origin: OK_ORIGIN } });
    check("preflight from allowed origin", res.status === 204 && res.headers.get("access-control-allow-origin") === OK_ORIGIN);
    res = await fetch(`${BASE}/subscribe`, { method: "OPTIONS", headers: { Origin: BAD_ORIGIN } });
    check("preflight from other origin gets no CORS header", !res.headers.get("access-control-allow-origin"));

    check("POST from other origin is 403", (await post(good("a@x.com"), BAD_ORIGIN)).status === 403);
    check("missing Turnstile token is 400", (await post(good("a@x.com", { turnstile: "" }))).status === 400);
    check("bad email is 400", (await post(good("not-an-email"))).status === 400);
    check("empty name is 400", (await post(good("a@x.com", { name: "  " }))).status === 400);

    check("valid signup is 200", (await post(good("Asha@Example.com"))).status === 200);
    check("repeat signup is 200", (await post(good("asha@example.com"))).status === 200);
    check("honeypot is 200 and stores nothing", (await post(good("bot@example.com", { website: "http://spam" }))).status === 200);

    check("list without token is 401", (await fetch(`${BASE}/subscribers`)).status === 401);
    let list = await admin();
    check("one subscriber stored, email lowercased, total included", list.count === 1 && list.total === 1 && list.subscribers[0].email === "asha@example.com", JSON.stringify(list));

    await post(good("evil@example.com", { name: "=HYPERLINK(1)" }));
    const csv = await (await fetch(`${BASE}/subscribers?format=csv`, { headers: ADMIN })).text();
    check("CSV has header and neutralizes a formula name", csv.startsWith("name,email,source,created_at") && csv.includes(`"'=HYPERLINK(1)"`), csv);

    const rows = JSON.parse(runWranglerD1(["--json", "--command", "SELECT unsub_token FROM subscribers WHERE email='asha@example.com'"]));
    const token = rows[0].results[0].unsub_token;
    res = await fetch(`${BASE}/unsubscribe?t=${token}`);
    check("unsubscribe page is 200", res.status === 200 && (await res.text()).includes("unsubscribed"));
    res = await fetch(`${BASE}/unsubscribe?t=wrong-token`);
    check("invalid token shows the same page", res.status === 200);
    list = await admin();
    check("unsubscribed person leaves the list", !list.subscribers.some((s) => s.email === "asha@example.com"));
    await post(good("asha@example.com"));
    list = await admin();
    check("re-signup does not undo an unsubscribe", !list.subscribers.some((s) => s.email === "asha@example.com"));

    // Visit counter: no cookie, no address, one number per combination.
    const hit = (body, origin = OK_ORIGIN) =>
      fetch(`${BASE}/hit`, {
        method: "POST",
        headers: { "Content-Type": "text/plain", Origin: origin },
        body: typeof body === "string" ? body : JSON.stringify(body),
      });
    const stats = async (query = "") => (await fetch(`${BASE}/stats${query}`, { headers: ADMIN })).json();
    check("hit from another origin is 403", (await hit({ source: "x" }, BAD_ORIGIN)).status === 403);
    check("hit with bad JSON is 400", (await hit("not json")).status === 400);
    check("hit is 204", (await hit({ source: "X", medium: "Social", campaign: "Bio!", path: "/" })).status === 204);
    check("same hit again is 204", (await hit({ source: "x", medium: "social", campaign: "bio", path: "/" })).status === 204);
    await hit({});
    await hit({ source: "t.co", path: "/blog/free-ai-stack/" }, "https://www.os.diwakaryadav.com.np");
    check("stats without token is 401", (await fetch(`${BASE}/stats`)).status === 401);
    const st = await stats("?days=7");
    const xRow = st.bySource.find((r) => r.source === "x");
    check("source, medium and campaign are cleaned and joined", xRow?.medium === "social" && xRow.visits === 2, JSON.stringify(st.bySource));
    check("campaign list shows the cleaned campaign", st.byCampaign.some((r) => r.source === "x" && r.campaign === "bio" && r.visits === 2), JSON.stringify(st.byCampaign));
    check("a missing source is counted as direct / none", st.bySource.some((r) => r.source === "direct" && r.medium === "none" && r.visits === 1), JSON.stringify(st.bySource));
    check("a referrer without a campaign is referral", st.bySource.some((r) => r.source === "t.co" && r.medium === "referral"), JSON.stringify(st.bySource));
    check("the os site is counted apart from the main site", st.bySite.some((r) => r.host === "os" && r.visits === 1) && st.bySite.some((r) => r.host === "site" && r.visits === 3), JSON.stringify(st.bySite));
    check("total adds up", st.total === 4, String(st.total));
    check("stats stores no address or cookie column", !JSON.stringify(st).match(/ip|cookie|email/i));

    let limited = false;
    for (let i = 0; i < 8 && !limited; i++) {
      limited = (await post(good(`rate${i}@example.com`), OK_ORIGIN, { "CF-Connecting-IP": "203.0.113.10" })).status === 429;
    }
    check("per-IP hourly limit returns 429", limited);

    // Contact messages.
    const send = (body, origin = OK_ORIGIN, extraHeaders = {}) =>
      fetch(`${BASE}/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: origin, ...extraHeaders },
        body: JSON.stringify(body),
      });
    const msg = (extra = {}) => ({
      source: "site-contact",
      name: "Rita",
      email: "Rita@Example.com",
      purpose: "Hiring / Job Opportunity",
      subject: "Hello",
      message: "Line one\nLine two",
      turnstile: "token",
      ...extra,
    });
    const messages = async () => (await fetch(`${BASE}/messages`, { headers: ADMIN })).json();

    check("contact from other origin is 403", (await send(msg(), BAD_ORIGIN)).status === 403);
    check("contact with an unknown source is 400", (await send(msg({ source: "other" }))).status === 400);
    check("contact without a message is 400", (await send(msg({ message: "  " }))).status === 400);
    check("contact without a name is 400", (await send(msg({ name: "" }))).status === 400);
    check("contact with a bad email is 400", (await send(msg({ email: "nope" }))).status === 400);
    check("contact without a Turnstile token is 400", (await send(msg({ turnstile: "" }))).status === 400);
    check("contact honeypot is 200 and stores nothing", (await send(msg({ website: "http://spam" }))).status === 200);
    check("messages without token is 401", (await fetch(`${BASE}/messages`)).status === 401);
    check("nothing stored so far", (await messages()).count === 0);

    check("valid contact is 200", (await send(msg())).status === 200);
    check("a Notes message needs no name or email", (await send({ source: "os-note", message: "Nice site", turnstile: "token" })).status === 200);
    const stored = await messages();
    const rita = stored.messages.find((m) => m.source === "site-contact");
    check("two messages stored", stored.count === 2, JSON.stringify(stored));
    check("contact fields stored, email lowercased, line break kept", rita?.email === "rita@example.com" && rita.name === "Rita" && rita.message === "Line one\nLine two" && rita.purpose === "Hiring / Job Opportunity", JSON.stringify(rita));
    check("a note stores no sender", stored.messages.find((m) => m.source === "os-note")?.email === "");
    check("messages never expose the network hash", !JSON.stringify(stored).includes("ip_hash"));

    limited = false;
    for (let i = 0; i < 8 && !limited; i++) {
      limited = (await send(msg({ message: `again ${i}` }), OK_ORIGIN, { "CF-Connecting-IP": "203.0.113.11" })).status === 429;
    }
    check("contact per-IP hourly limit returns 429", limited);
  } finally {
    if (devWorker) await devWorker.stop();
    rmSync(persist, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  }
}

await runUnitTests();
await runWranglerIntegrationTests();

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);

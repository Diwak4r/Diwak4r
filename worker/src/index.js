// Subscribe, Contact, and Analytics Worker for diwakaryadav.com.np and os.diwakaryadav.com.np.
// POST /subscribe        public, protected by Turnstile + per-IP limit
// GET  /unsubscribe?t=   public, one token per subscriber
// GET  /subscribers      private, Bearer ADMIN_TOKEN, JSON (paginated) or ?format=csv
// POST /contact          public, a contact-form or Notes message; Turnstile + per-IP limit
// GET  /messages         private, Bearer ADMIN_TOKEN, newest first
// POST /hit              public, counts one visit that arrived from outside (no cookie, no address)
// GET  /stats?days=30    private, Bearer ADMIN_TOKEN, visit totals by source, campaign and page

const NAME_MAX = 100;
const EMAIL_MAX = 254;
const SOURCE_MAX = 200;
const HOURLY_LIMIT_PER_IP = 5;
const MESSAGE_MAX = 5000;
const SHORT_FIELD_MAX = 200;
const MESSAGE_SOURCES = ["site-contact", "os-contact", "os-note"]; // os-note has no name or email
const HOUR_MS = 3_600_000;
const MAX_HIT_ROWS_PER_DAY = 2000; // keeps a flood of made-up paths/campaigns from filling the table
const SUBSCRIBERS_DEFAULT_LIMIT = 200;
const SUBSCRIBERS_MAX_LIMIT = 1000;
const NTFY_TOPIC_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TURNSTILE_URL = "https://challenges.cloudflare.com/turnstile/v0/siteverify";
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const cors = corsHeaders(request.headers.get("Origin"), env);

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: cors });
    }

    try {
      if (request.method === "POST" && url.pathname === "/subscribe") return await subscribe(request, env, cors);
      if (request.method === "GET" && url.pathname === "/unsubscribe") return await unsubscribe(url, env);
      if (request.method === "GET" && url.pathname === "/subscribers") return await listSubscribers(request, url, env);
      if (request.method === "POST" && url.pathname === "/contact") return await contact(request, env, cors, ctx);
      if (request.method === "GET" && url.pathname === "/messages") return await listMessages(request, env);
      if (request.method === "POST" && url.pathname === "/hit") return await recordHit(request, env, cors);
      if (request.method === "GET" && url.pathname === "/stats") return await stats(request, url, env);
      return json({ error: "not_found" }, 404, cors);
    } catch (err) {
      console.error("worker failure", url.pathname, err?.message || err);
      return json({ error: "server_error" }, 500, cors);
    }
  },

};

function corsHeaders(origin, env) {
  const raw = typeof env?.ALLOWED_ORIGINS === "string" ? env.ALLOWED_ORIGINS : "";
  const allowed = raw
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  if (!origin || !allowed.includes(origin)) return { Vary: "Origin" };
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function json(body, status, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...extra },
  });
}

function clean(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max);
}

function getClientIp(request) {
  return clean(request.headers.get("CF-Connecting-IP"), 64);
}

async function sha256Bytes(text) {
  return crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
}

async function sha256(text) {
  const bytes = await sha256Bytes(text);
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function verifyTurnstile(token, ip, env) {
  const secret = typeof env?.TURNSTILE_SECRET === "string" ? env.TURNSTILE_SECRET.trim() : "";
  if (typeof token !== "string" || !token || !secret) return false;
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip) form.append("remoteip", ip);
  try {
    const res = await fetch(TURNSTILE_URL, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return false;
    const out = await res.json();
    return out?.success === true;
  } catch (err) {
    console.error("turnstile verify error", err?.message || err);
    return false;
  }
}

async function subscribe(request, env, cors) {
  if (!cors["Access-Control-Allow-Origin"]) return json({ error: "forbidden" }, 403, cors);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_json" }, 400, cors);
  }

  // Honeypot: a bot fills the hidden field. Reply with success and store nothing.
  if (body?.website) return json({ ok: true }, 200, cors);

  const name = clean(body?.name, NAME_MAX);
  const email = clean(body?.email, EMAIL_MAX).toLowerCase();
  const source = clean(body?.source, SOURCE_MAX);
  if (!name || !EMAIL_RE.test(email)) return json({ error: "invalid" }, 400, cors);

  const ip = getClientIp(request);
  if (!(await verifyTurnstile(body?.turnstile, ip, env))) return json({ error: "captcha" }, 400, cors);

  let ipHash;
  if (ip) {
    ipHash = await sha256(ip + (env.IP_SALT || ""));
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM subscribers WHERE ip_hash = ? AND created_at > ?")
      .bind(ipHash, Date.now() - HOUR_MS)
      .first();
    if ((recent?.n ?? 0) >= HOURLY_LIMIT_PER_IP) return json({ error: "rate_limited" }, 429, cors);
  } else {
    // Do not collapse missing-IP callers into a shared abuse bucket.
    ipHash = `untracked:${crypto.randomUUID()}`;
  }

  // A repeat email changes nothing, so a person who unsubscribed stays unsubscribed.
  await env.DB.prepare(
    "INSERT INTO subscribers (email, name, source, ip_hash, unsub_token, created_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING",
  )
    .bind(email, name, source, ipHash, crypto.randomUUID(), Date.now())
    .run();

  return json({ ok: true }, 200, cors);
}

// Same as clean(), but a message keeps its line breaks and tabs.
function cleanMessage(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").trim().slice(0, max);
}

// One phone push per message through ntfy.sh. It carries the name, the source and the subject only:
// no email address and no message text, because ntfy.sh is a third-party server. Read the full
// message with `node messages.mjs`. A failed push never fails the visitor's request.
async function notify(env, source, name, subject) {
  const topic = typeof env?.NTFY_TOPIC === "string" ? env.NTFY_TOPIC.trim() : "";
  if (!topic || !NTFY_TOPIC_RE.test(topic)) return;
  const sender = name || "a visitor";
  const body = subject ? `${sender}: ${subject}` : sender;
  try {
    const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
      method: "POST",
      headers: { Title: `New portfolio message (${source})`, Tags: "incoming_envelope" },
      body: body.slice(0, 200),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) console.error("ntfy push failed", res.status);
  } catch (err) {
    console.error("ntfy push error", err?.message || err);
  }
}

async function contact(request, env, cors, ctx) {
  if (!cors["Access-Control-Allow-Origin"]) return json({ error: "forbidden" }, 403, cors);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "bad_json" }, 400, cors);
  }

  // Honeypot: a bot fills the hidden field. Reply with success and store nothing.
  if (body?.website) return json({ ok: true }, 200, cors);

  const source = clean(body?.source, 20);
  if (!MESSAGE_SOURCES.includes(source)) return json({ error: "invalid" }, 400, cors);
  const message = cleanMessage(body?.message, MESSAGE_MAX);
  const name = clean(body?.name, NAME_MAX);
  const email = clean(body?.email, EMAIL_MAX).toLowerCase();
  const needsSender = source !== "os-note";
  if (!message || (needsSender && (!name || !EMAIL_RE.test(email)))) return json({ error: "invalid" }, 400, cors);

  const ip = getClientIp(request);
  if (!(await verifyTurnstile(body?.turnstile, ip, env))) return json({ error: "captcha" }, 400, cors);

  let ipHash;
  if (ip) {
    ipHash = await sha256(ip + (env.IP_SALT || ""));
    const recent = await env.DB.prepare("SELECT COUNT(*) AS n FROM messages WHERE ip_hash = ? AND created_at > ?")
      .bind(ipHash, Date.now() - HOUR_MS)
      .first();
    if ((recent?.n ?? 0) >= HOURLY_LIMIT_PER_IP) return json({ error: "rate_limited" }, 429, cors);
  } else {
    ipHash = `untracked:${crypto.randomUUID()}`;
  }

  const subject = clean(body?.subject, SHORT_FIELD_MAX);
  await env.DB.prepare(
    "INSERT INTO messages (source, name, email, purpose, subject, message, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
  )
    .bind(source, name, needsSender ? email : "", clean(body?.purpose, SHORT_FIELD_MAX), subject, message, ipHash, Date.now())
    .run();

  if (ctx?.waitUntil) ctx.waitUntil(notify(env, source, name, subject));
  else await notify(env, source, name, subject);

  return json({ ok: true }, 200, cors);
}

async function listMessages(request, env) {
  if (!(await isAdmin(request, env))) return json({ error: "unauthorized" }, 401);
  const { results } = await env.DB.prepare(
    "SELECT id, source, name, email, purpose, subject, message, created_at FROM messages ORDER BY created_at DESC LIMIT 200",
  ).all();
  const rows = results.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }));
  return json({ count: rows.length, messages: rows }, 200);
}

async function unsubscribe(url, env) {
  const token = url.searchParams.get("t") || "";
  if (token) {
    await env.DB.prepare("UPDATE subscribers SET unsubscribed_at = ? WHERE unsub_token = ? AND unsubscribed_at IS NULL")
      .bind(Date.now(), token)
      .run();
  }
  // Same page for a valid and an invalid token, so nobody can probe for tokens.
  return new Response(UNSUBSCRIBED_PAGE, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function isAdmin(request, env) {
  const token = typeof env?.ADMIN_TOKEN === "string" ? env.ADMIN_TOKEN : "";
  if (!token) return false;
  const header = request.headers.get("Authorization") || "";
  if (!header) return false;
  // Compare SHA-256 digests so timingSafeEqual always checks fixed 32-byte buffers without leaking token length.
  const [givenDigest, expectedDigest] = await Promise.all([
    sha256Bytes(header),
    sha256Bytes(`Bearer ${token}`),
  ]);
  if (typeof crypto.subtle.timingSafeEqual === "function") {
    return crypto.subtle.timingSafeEqual(givenDigest, expectedDigest);
  }
  const a = new Uint8Array(givenDigest);
  const b = new Uint8Array(expectedDigest);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

// A leading = + - @ makes a spreadsheet run the cell as a formula, so prefix a quote.
function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

async function listSubscribers(request, url, env) {
  if (!(await isAdmin(request, env))) return json({ error: "unauthorized" }, 401);

  const parsedLimit = Number.parseInt(url.searchParams.get("limit") || String(SUBSCRIBERS_DEFAULT_LIMIT), 10);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0
    ? Math.min(parsedLimit, SUBSCRIBERS_MAX_LIMIT)
    : SUBSCRIBERS_DEFAULT_LIMIT;
  const parsedOffset = Number.parseInt(url.searchParams.get("offset") || "0", 10);
  const offset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0;

  const [countRow, { results }] = await Promise.all([
    env.DB.prepare("SELECT COUNT(*) AS total FROM subscribers WHERE unsubscribed_at IS NULL").first(),
    env.DB.prepare(
      "SELECT name, email, source, created_at FROM subscribers WHERE unsubscribed_at IS NULL ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?",
    )
      .bind(limit, offset)
      .all(),
  ]);
  const total = countRow?.total ?? 0;
  const rows = results.map((r) => ({ ...r, created_at: new Date(r.created_at).toISOString() }));

  if (url.searchParams.get("format") !== "csv") {
    return json({ count: rows.length, total, limit, offset, subscribers: rows }, 200);
  }

  const lines = ["name,email,source,created_at", ...rows.map((r) => [r.name, r.email, r.source, r.created_at].map(csvCell).join(","))];
  return new Response(lines.join("\n"), {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// Counts a landing by day, site, source, medium, campaign and page. It keeps one number per
// combination. It never stores an address, a cookie, or anything that points to a person.
function slug(value, max) {
  return typeof value === "string" ? value.toLowerCase().replace(/[^a-z0-9._-]/g, "").slice(0, max) : "";
}

async function recordHit(request, env, cors) {
  const origin = request.headers.get("Origin");
  if (!cors["Access-Control-Allow-Origin"] || !origin) return new Response(null, { status: 403 });
  const host = new URL(origin).hostname.split(".").includes("os") ? "os" : "site";

  const ip = getClientIp(request);
  if (ip && env.HIT_LIMITER && !(await env.HIT_LIMITER.limit({ key: ip })).success) {
    return new Response(null, { status: 429, headers: cors });
  }

  let body;
  try {
    body = JSON.parse(await request.text());
  } catch {
    return new Response(null, { status: 400, headers: cors });
  }

  let source = slug(body?.source, 60) || "direct";
  let medium = slug(body?.medium, 40) || (source === "direct" ? "none" : "referral");
  let campaign = slug(body?.campaign, 60);
  let path = typeof body?.path === "string" && body.path.startsWith("/") ? body.path.replace(/[^!-~]/g, "").slice(0, 120) : "/";
  const day = new Date().toISOString().slice(0, 10);

  const rows = await env.DB.prepare("SELECT COUNT(*) AS n FROM hits WHERE day = ?").bind(day).first();
  if ((rows?.n ?? 0) >= MAX_HIT_ROWS_PER_DAY) {
    source = "other";
    medium = "other";
    campaign = "";
    path = "/other";
  }

  await env.DB.prepare(
    "INSERT INTO hits (day, host, source, medium, campaign, path, n) VALUES (?, ?, ?, ?, ?, ?, 1) ON CONFLICT(day, host, source, medium, campaign, path) DO UPDATE SET n = n + 1",
  )
    .bind(day, host, source, medium, campaign, path)
    .run();

  return new Response(null, { status: 204, headers: cors });
}

async function stats(request, url, env) {
  if (!(await isAdmin(request, env))) return json({ error: "unauthorized" }, 401);

  const days = Math.min(Math.max(parseInt(url.searchParams.get("days") || "30", 10) || 30, 1), 365);
  const since = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);
  const run = async (sql) => (await env.DB.prepare(sql).bind(since).all()).results;

  const [bySite, bySource, byCampaign, byPage, byDay] = await Promise.all([
    run("SELECT host, SUM(n) AS visits FROM hits WHERE day >= ? GROUP BY host ORDER BY visits DESC"),
    run("SELECT source, medium, SUM(n) AS visits FROM hits WHERE day >= ? GROUP BY source, medium ORDER BY visits DESC LIMIT 30"),
    run("SELECT source, campaign, SUM(n) AS visits FROM hits WHERE day >= ? AND campaign != '' GROUP BY source, campaign ORDER BY visits DESC LIMIT 30"),
    run("SELECT host, path, SUM(n) AS visits FROM hits WHERE day >= ? GROUP BY host, path ORDER BY visits DESC LIMIT 20"),
    run("SELECT day, SUM(n) AS visits FROM hits WHERE day >= ? GROUP BY day ORDER BY day"),
  ]);
  const total = bySite.reduce((sum, r) => sum + r.visits, 0);
  return json({ days, since, total, bySite, bySource, byCampaign, byPage, byDay }, 200);
}

const UNSUBSCRIBED_PAGE = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Unsubscribed</title>
<style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#FEFAE0;color:#2D3748;font:18px/1.6 Georgia,serif}main{max-width:30rem;padding:2rem}a{color:#8F5A41}</style>
</head><body><main><h1>You are unsubscribed.</h1><p>I will not email you again. Thank you for reading.</p><p><a href="https://www.diwakaryadav.com.np/">Back to the site</a></p></main></body></html>`;

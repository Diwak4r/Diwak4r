// Main static-site verification: serves the repo root and exercises every
// local route with Playwright (console/page errors, exactly-one <h1>, no local
// 4xx/5xx) plus mobile-menu aria-expanded sync and whole-site link integrity.
// Run with: node scripts/verify-main-site.mjs   (from repo root)
import { chromium } from "playwright";
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium } from "./lib/browser.mjs";

const ROOT = path.resolve(fileURLToPath(import.meta.url), "..", "..");
const PORT = 4189;
const TYPES = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".xml": "application/xml",
  ".txt": "text/plain",
  ".webmanifest": "application/manifest+json",
};

const server = http.createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
  let file = path.join(ROOT, p);
  if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    file = path.join(ROOT, p === "/" ? "index.html" : path.join(p, "index.html"));
  }
  if (!fs.existsSync(file)) {
    res.writeHead(404);
    res.end("nf");
    return;
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] || "application/octet-stream" });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(PORT, r));

const blogRoot = path.join(ROOT, "blog");
const blogRoutes = fs.existsSync(blogRoot)
  ? fs
      .readdirSync(blogRoot)
      .filter((d) => {
        const dir = path.join(blogRoot, d);
        return fs.statSync(dir).isDirectory() && fs.existsSync(path.join(dir, "index.html"));
      })
      .sort()
      .map((d) => `/blog/${d}/`)
  : [];

const routes = ["/", "/projects/", "/about/", "/blog/", ...blogRoutes];
routes.push("/contact/", "/thank-you/", "/privacy/", "/404.html");

const browser = await launchChromium(chromium);
const results = [];
const check = (n, p, d = "") => results.push({ n, p: Boolean(p), d });

for (const route of routes) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const cerr = [];
  const perr = [];
  const bad = [];
  page.on("console", (m) => m.type() === "error" && cerr.push(m.text()));
  page.on("pageerror", (e) => perr.push(e.message));
  page.on("response", (r) => {
    const u = r.url();
    if (u.includes(`127.0.0.1:${PORT}`) && r.status() >= 400) bad.push(`${r.status()} ${u}`);
  });
  const resp = await page.goto(`http://127.0.0.1:${PORT}${route}`, { waitUntil: "networkidle" }).catch(() => null);
  const status = resp ? resp.status() : "ERR";
  const h1 = await page.locator("h1").count();
  check(`${route} → HTTP ${status}`, status === 200, `status ${status}`);
  check(`${route} exactly one <h1>`, h1 === 1, `${h1} h1`);
  if (route.startsWith("/blog/") && route !== "/blog/") {
    const robotsCount = await page.locator('head meta[name="robots"]').count();
    const rssCount = await page.locator('head link[rel="alternate"][type="application/rss+xml"]').count();
    check(`${route} has <meta name="robots">`, robotsCount >= 1, `${robotsCount}`);
    check(`${route} has RSS alternate <link>`, rssCount >= 1, `${rssCount}`);
  }
  check(`${route} no console errors`, cerr.length === 0, cerr.join(" | "));
  check(`${route} no uncaught page errors`, perr.length === 0, perr.join(" | "));
  check(`${route} no local 4xx/5xx`, bad.length === 0, bad.join(" | "));
  await ctx.close();
}

// Mobile menu aria-expanded sync (shared js on every page)
{
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "networkidle" });
  const btn = page.locator(".mobile-menu-btn");
  const before = await btn.getAttribute("aria-expanded");
  await btn.click();
  await page.waitForTimeout(200);
  const afterOpen = await btn.getAttribute("aria-expanded");
  const open = await page.locator(".nav-links").evaluate((el) => el.classList.contains("nav-links-open")).catch(() => false);
  await btn.click();
  await page.waitForTimeout(200);
  const afterClose = await btn.getAttribute("aria-expanded");
  check("mobile-menu aria-expanded starts false", before === "false", `${before}`);
  check("mobile-menu aria-expanded → true on open", afterOpen === "true", `${afterOpen}`);
  check("mobile-menu nav opens (class toggled)", open, `${open}`);
  check("mobile-menu aria-expanded → false on close", afterClose === "false", `${afterClose}`);
  await page.close();
}

// Whole-site internal link + asset integrity (root-resolved for absolute paths;
// separate roots, scratch/audit folders, and data/ are excluded).
const IGNORE_PATH_RE =
  /(^|\/)(portfolio-os|node_modules|\.claude|\.task|\.next|\.qa-screens|CLAUDE-SECURITY-[^/]*|data|reports|\.git|\.github|worker|scripts|\.live-qa|\.workbuddy[^/]*|\.agent[^/]*)(\/|$)/;

const htmlFiles = [];
for (const f of fs.readdirSync(ROOT, { recursive: true })) {
  const rel = String(f).replace(/\\/g, "/");
  if (IGNORE_PATH_RE.test(rel)) continue;
  const full = path.join(ROOT, f);
  if (fs.statSync(full).isFile() && rel.endsWith(".html")) htmlFiles.push(full);
}

const broken = [];
for (const f of htmlFiles) {
  const html = fs.readFileSync(f, "utf8");
  for (const m of html.matchAll(/(?:href|src)=["']([^"']+)["']/g)) {
    const ref = m[1];
    if (/^(https?:|mailto:|tel:|#|data:|javascript:)/.test(ref)) continue;
    const clean = ref.split("#")[0].split("?")[0];
    if (!clean) continue;
    const target = ref.startsWith("/") ? path.join(ROOT, clean) : path.join(path.dirname(f), clean);
    const exists =
      (fs.existsSync(target) && (fs.statSync(target).isFile() || fs.existsSync(path.join(target, "index.html")))) ||
      fs.existsSync(path.join(target, "index.html"));
    if (!exists) broken.push(`${path.relative(ROOT, f)} → ${ref}`);
  }
}
check("All internal HTML local refs resolve", broken.length === 0, broken.slice(0, 10).join(" | "));

await browser.close();
server.close();
const passed = results.filter((r) => r.p).length;
console.log("\n=== MAIN SITE VERIFICATION ===");
for (const r of results) console.log(`${r.p ? "PASS" : "FAIL"} — ${r.n}${r.d ? " (" + r.d + ")" : ""}`);
console.log(`\n${passed}/${results.length} passed (${routes.length} routes, ${blogRoutes.length} blog posts)`);
if (passed !== results.length) process.exitCode = 1;

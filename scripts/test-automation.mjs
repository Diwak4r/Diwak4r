// Unit and integration checks for gen-blogs, gen-seo-files,
// cross-platform script hygiene, and GitHub workflows.
// Run with: node scripts/test-automation.mjs
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { applyHead, publishedPages } from "./gen-head.mjs";
import { decode, rssDate, generateSeoFiles } from "./gen-seo-files.mjs";
import { POSTS, renderPost } from "./gen-blogs.mjs";
import { findChromiumExecutable } from "./lib/browser.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");

let failed = 0;
function check(label, fn) {
  try {
    fn();
    console.log(`PASS  ${label}`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${label} -> ${err.message}`);
  }
}

async function checkAsync(label, fn) {
  try {
    await fn();
    console.log(`PASS  ${label}`);
  } catch (err) {
    failed++;
    console.error(`FAIL  ${label} -> ${err.message}`);
  }
}

// 1. gen-blogs.mjs output fixes
check("gen-blogs renderPost fixes CLS media=print, hardcoded date, svg og:image, and main tag", () => {
  const html = renderPost(POSTS[0]);
  assert.ok(!html.includes('media="print"'), "must not emit media=print stylesheet");
  assert.ok(!html.includes("2026-08-09"), "must not hardcode 2026-08-09");
  assert.ok(!/og:image"\s+content="[^"]+\.svg"/.test(html), "og:image must not be .svg");
  assert.ok(html.includes('<main class="section" id="main-content">'), "must use <main id='main-content'>");
  assert.ok(html.includes('href="/feed.xml"'), "must link /feed.xml");
  assert.ok(html.includes('href="/llms.txt"'), "must link /llms.txt");
});

// 2. gen-seo-files.mjs guards & entities
check("gen-seo-files rssDate guards empty/invalid inputs", () => {
  const dEmpty = rssDate(undefined);
  assert.ok(dEmpty && !dEmpty.includes("Invalid"), `unexpected rssDate(undefined): ${dEmpty}`);
  const dMonth = rssDate("2026-01");
  assert.ok(dMonth.includes("Jan 2026"), `unexpected rssDate('2026-01'): ${dMonth}`);
});

check("gen-seo-files decode handles full HTML entities", () => {
  assert.equal(decode("Tom &amp; Jerry &mdash; &#39;Hi&#39; &ldquo;Ok&rdquo; &#x2019;"), "Tom & Jerry - 'Hi' \"Ok\" ’");
});

check("generated sitemap.xml, llms.txt, llms-full.txt, feed.xml have the API base and proper date sorting", () => {
  const { posts, sitemapXml, llmsTxt, llmsFullTxt, feedXml } = generateSeoFiles({ write: false });
  assert.ok(sitemapXml.includes("https://www.diwakaryadav.com.np/projects/"));
  assert.ok(llmsTxt.includes("https://www.diwakaryadav.com.np/llms-full.txt"));
  assert.ok(llmsFullTxt.includes("https://api.diwakaryadav.com.np/v1"));
  assert.ok(!feedXml.includes("Invalid Date"));
  assert.equal((feedXml.match(/<item>/g) || []).length, 25);
  const idxSimple = posts.findIndex((p) => p.file.includes("simple-tool-ideas"));
  const idxTrending = posts.findIndex((p) => p.file.includes("trending-llms"));
  assert.ok(idxSimple > idxTrending && idxSimple >= 14, `simple-tool-ideas (2026-01) should sort in Jan 2026, got index ${idxSimple}`);
});

check("robots.txt omits Crawl-delay and allows AI search crawlers", () => {
  const robots = readFileSync(join(ROOT, "robots.txt"), "utf8");
  assert.ok(!/Crawl-delay/i.test(robots), "robots.txt must not set Crawl-delay");
  for (const bot of ["OAI-SearchBot", "GPTBot", "ClaudeBot", "PerplexityBot", "Google-Extended"]) {
    assert.ok(robots.includes(bot), `robots.txt should mention ${bot}`);
  }
});

// 3. Cross-platform script hygiene
check("no hardcoded C:/Users/acer or cmd /c copy in scripts/", () => {
  for (const name of [
    "verify-main-site.mjs",
    "verify-consent-ui.mjs",
    "verify-contact-ui.mjs",
    "verify-landing.mjs",
    "verify-subscribe-ui.mjs",
    "perf-audit.mjs",
    "lighthouse-audit.mjs",
  ]) {
    const src = readFileSync(join(ROOT, "scripts", name), "utf8");
    assert.ok(!src.includes("C:/Users/acer"), `${name} still hardcodes C:/Users/acer`);
    assert.ok(!src.includes('cmd /c'), `${name} still uses cmd /c`);
    assert.ok(!src.includes('"cmd"'), `${name} still spawns cmd`);
  }
});

await checkAsync("browser helper resolves Chromium cleanly", async () => {
  const exe = await findChromiumExecutable();
  // On machines without any browser installed it may return null, but must not throw
  assert.ok(exe === null || existsSync(exe), `resolved non-existent browser path: ${exe}`);
});

// 4. GitHub workflows checks
check("GitHub workflows use checkout@v4, and run checks", () => {
  const deploy = readFileSync(join(ROOT, ".github", "workflows", "deploy.yml"), "utf8");
  assert.ok(!deploy.includes("checkout@v7"), "deploy.yml must not use checkout@v7");
  assert.ok(deploy.includes("actions/checkout@v4"), "deploy.yml must use checkout@v4");
  assert.ok(deploy.includes("npm test"), "deploy.yml must run verification before deploy");
  for (const excluded of ["README.md", "CLAUDE.md", "specs", "_headers", "scripts", "worker", "portfolio-os", "CLAUDE-SECURITY-"]) {
    assert.ok(deploy.includes(excluded), `deploy.yml should exclude ${excluded}`);
  }

});

// 5. Shared head rules
check("every page has the current head rules (run npm run seo)", () => {
  for (const f of publishedPages(ROOT)) {
    const html = readFileSync(join(ROOT, f), "utf8");
    assert.equal(applyHead(html), html, `${f} is out of date`);
    assert.ok(html.includes("Content-Security-Policy"), `${f} has no CSP`);
  }
});

console.log(failed ? `\n${failed} check(s) failed` : "\nAll automation & CI checks passed");
process.exit(failed ? 1 : 0);

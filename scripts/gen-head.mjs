// Applies the shared head rules to every published page. Safe to run again.
// - Content-Security-Policy meta (GitHub Pages ignores _headers)
// - prefetch rules, so a hovered link opens without the server wait
// - asset versions, aria-current on the active nav link
// Usage: node scripts/gen-head.mjs
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const ASSET_VERSION = "20261223i";

// 'unsafe-inline' stays for scripts: Cloudflare injects an inline script whose text changes
// on each request, so a hash list would block it. frame-ancestors does not work in a meta tag.
export const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com https://challenges.cloudflare.com https://www.googletagmanager.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: https://*.google-analytics.com https://www.googletagmanager.com",
  "connect-src 'self' https://cloudflareinsights.com https://subscribe.diwakaryadav.com.np https://*.google-analytics.com https://*.analytics.google.com https://www.googletagmanager.com",
  "frame-src 'self' https://challenges.cloudflare.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

const RULES = JSON.stringify({
  prefetch: [
    {
      where: { and: [{ href_matches: "/*" }, { not: { href_matches: "/*.(xml|txt|json)" } }] },
      eagerness: "moderate",
    },
  ],
});

export function applyHead(html) {
  const nl = html.includes("\r\n") ? "\r\n" : "\n";
  let out = html
    .replace(/[ \t]*<meta http-equiv="Content-Security-Policy"[^>]*>\r?\n/g, "")
    .replace(/[ \t]*<script type="speculationrules">.*?<\/script>\r?\n/g, "");
  out = out.replace(
    /([ \t]*)<meta charset="UTF-8"\s*\/?>\r?\n/i,
    (m, pad) => `${m}${pad}<meta http-equiv="Content-Security-Policy" content="${CSP}">${nl}`
  );
  out = out.replace(/<\/head>/i, `    <script type="speculationrules">${RULES}</script>${nl}</head>`);
  return out
    .replace(/((?:css\/style|js\/script)\.[0-9a-f]+\.(?:css|js)|js\/contact\.js|css\/contact\.css)(?:\?v=\w+)?"/g, `$1?v=${ASSET_VERSION}"`)
    .replace(/class="nav-link active"(?! aria-current)/g, 'class="nav-link active" aria-current="page"');
}

export function publishedPages(root = ROOT) {
  const dirs = ["about", "projects", "blog", "contact", "privacy", "thank-you"];
  const posts = readdirSync(join(root, "blog"), { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => `blog/${d.name}`);
  return ["index.html", "404.html", ...[...dirs, ...posts].map((d) => `${d}/index.html`)].filter((f) =>
    existsSync(join(root, f))
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let changed = 0;
  const pages = publishedPages();
  for (const f of pages) {
    const before = readFileSync(join(ROOT, f), "utf8");
    const after = applyHead(before);
    if (after !== before) {
      writeFileSync(join(ROOT, f), after, "utf8");
      changed++;
    }
  }
  console.log(`head rules: ${pages.length} pages, ${changed} changed`);
}

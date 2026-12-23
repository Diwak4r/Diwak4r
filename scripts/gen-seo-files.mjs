// Builds sitemap.xml, llms.txt, llms-full.txt, and feed.xml from the site pages.
// Run after adding or editing pages: `npm run seo`.
import { readFileSync, writeFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { execSync } from "node:child_process";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const SITE = "https://www.diwakaryadav.com.np";

const MAIN_PAGES = [
  "index.html",
  "about/index.html",
  "projects/index.html",
  "blog/index.html",
  "contact/index.html",
];

const NAMED_ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
  ndash: "-",
  mdash: "-",
  hellip: "...",
  middot: "·",
  copy: "©",
  reg: "®",
  trade: "™",
};

export function decode(str) {
  if (!str) return "";
  return String(str)
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&([a-zA-Z]+);/g, (full, name) => NAMED_ENTITIES[name] ?? full)
    .replace(/\s+/g, " ")
    .trim();
}

export function xml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function normalizeSortDate(d) {
  if (!d || typeof d !== "string") return "";
  return d.length === 7 ? `${d}-01` : d;
}

export function rssDate(d) {
  if (!d || typeof d !== "string") return new Date().toUTCString();
  const normalized = normalizeSortDate(d);
  const parsed = new Date(`${normalized}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return new Date().toUTCString();
  return parsed.toUTCString();
}

const pick = (html, re) => (html.match(re) || [])[1];

function gitDate(file, rootDir = ROOT) {
  try {
    return execSync(`git log -1 --format=%cs -- "${file}"`, { cwd: rootDir, stdio: ["ignore", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return "";
  }
}

function readPage(file, rootDir = ROOT, fallbackDate = "") {
  const full = join(rootDir, file);
  if (!existsSync(full)) return null;
  const html = readFileSync(full, "utf8");
  const canonical = pick(html, /<link rel="canonical" href="([^"]+)"/) || `${SITE}/${file.replace(/index\.html$/, "")}`;
  const title = decode((pick(html, /<title>([^<]+)<\/title>/) || "").replace(/\s*\|\s*Diwakar Ray Yadav\s*$/, ""));
  const description = decode(pick(html, /<meta name="description"\s+content="([^"]+)"/) || "");
  const modified =
    pick(html, /"dateModified":\s*"([0-9-]{10})/) ||
    pick(html, /<meta property="article:modified_time" content="([0-9-]{10})/) ||
    gitDate(file, rootDir) ||
    fallbackDate ||
    new Date().toISOString().slice(0, 10);
  const rawPublished = pick(html, /"datePublished":\s*"([0-9-]{7,10})/) || modified;
  const published = normalizeSortDate(rawPublished);
  const section = decode(pick(html, /"articleSection":\s*"([^"]+)"/) || "AI");
  return { file, canonical, title, description, modified, published, section };
}

export function generateSeoFiles({ rootDir = ROOT, write = true } = {}) {
  const blogRoot = join(rootDir, "blog");
  const blogPosts = existsSync(blogRoot)
    ? readdirSync(blogRoot)
        .filter((d) => statSync(join(blogRoot, d)).isDirectory() && existsSync(join(blogRoot, d, "index.html")))
        .map((d) => `blog/${d}/index.html`)
    : [];

  const main = MAIN_PAGES.map((f) => readPage(f, rootDir)).filter(Boolean);

  const posts = blogPosts
    .map((f) => readPage(f, rootDir))
    .filter(Boolean)
    .sort((a, b) => normalizeSortDate(b.published).localeCompare(normalizeSortDate(a.published)));

  const urls = [...main, ...posts]
    .map((p) => `  <url>\n    <loc>${p.canonical}</loc>\n    <lastmod>${p.modified}</lastmod>\n  </url>`)
    .join("\n");
  const sitemapXml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;

  const line = (p) => `- [${p.title}](${p.canonical}): ${p.description}`;

  const llmsTxt = `# Diwakar Ray Yadav

> BIT student in Kathmandu, Nepal. Product Experience QA, product tester, and alpha tester at Springbase AI. Tests AI products and new models by building with them and writes about AI tools, models, and agents in plain English.

Diwakar started in office work (NEPSE share trading and IT support), moved into AI through The Mindsnack, and built Nepal AI Gateway, a free OpenAI-compatible AI API (portal: https://ai.diwakaryadav.com.np/, API base: https://api.diwakaryadav.com.np/v1) for developers in Nepal that needs no international card. He posts model tests and one-file Three.js builds on X as @Norwakar.

## Pages

${main.map(line).join("\n")}

## Blog posts

${posts.map(line).join("\n")}

## Projects and profiles

- [Nepal AI Gateway](https://ai.diwakaryadav.com.np/): Web portal for a free OpenAI-compatible AI API for developers in Nepal (V2 API base: https://api.diwakaryadav.com.np/v1, no card needed).
- [DiwakarOS](https://www.os.diwakaryadav.com.np/): The macOS-desktop version of this portfolio, running in the browser.
- [GitHub](https://github.com/Diwak4r): Source code for his projects.
- [X (@Norwakar)](https://x.com/Norwakar): AI model tests, builds, and news.

## Optional

- [Full LLM Guide (llms-full.txt)](${SITE}/llms-full.txt): Extended site reference.
- [RSS feed](${SITE}/feed.xml): Latest blog posts.
- [Sitemap](${SITE}/sitemap.xml): Every page on the site.
`;

  const llmsFullTxt = `# Diwakar Ray Yadav — Extended Reference (llms-full.txt)

> BIT student in Kathmandu, Nepal. Product Experience QA, product tester, and alpha tester at Springbase AI. Tests AI products and new models by building with them and writes about AI tools, models, and agents in plain English.

## Identity & Flagship Systems

- **Name**: Diwakar Ray Yadav
- **Role**: Product Experience QA, product tester, and alpha tester at Springbase AI; BIT student in Kathmandu, Nepal
- **Main Portfolio**: ${SITE}/
- **DiwakarOS**: https://www.os.diwakaryadav.com.np/
- **Nepal AI Gateway (Web Portal)**: https://ai.diwakaryadav.com.np/
- **Nepal AI Gateway (V2 OpenAI-compatible API Base)**: https://api.diwakaryadav.com.np/v1 (exposes stealth model \`diwakar\`, 2M tokens/day, no international card required)
- **GitHub**: https://github.com/Diwak4r
- **X**: https://x.com/Norwakar

## Site Pages

${main.map((p) => `- [${p.title}](${p.canonical}) (updated ${p.modified}): ${p.description}`).join("\n")}

## All Blog Posts (${posts.length})

${posts.map((p) => `- [${p.title}](${p.canonical}) | Published: ${p.published} | Modified: ${p.modified} | Section: ${p.section}\n  ${p.description}`).join("\n")}
`;

  const items = posts
    .map((p) => {
      return `    <item>
      <title>${xml(p.title)}</title>
      <link>${p.canonical}</link>
      <guid>${p.canonical}</guid>
      <pubDate>${rssDate(p.published)}</pubDate>
      <description>${xml(p.description)}</description>
      <category>${xml(p.section)}</category>
    </item>`;
    })
    .join("\n\n");

  const latestMod = posts.length
    ? posts.map((p) => p.modified).sort().pop()
    : new Date().toISOString().slice(0, 10);

  const feedXml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Diwakar Ray Yadav Blog</title>
    <link>${SITE}/blog/</link>
    <description>What I learn from testing AI tools and building with them.</description>
    <language>en</language>
    <lastBuildDate>${rssDate(latestMod)}</lastBuildDate>
    <atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml" />

${items}
  </channel>
</rss>
`;

  if (write) {
    writeFileSync(join(rootDir, "sitemap.xml"), sitemapXml, "utf8");
    writeFileSync(join(rootDir, "llms.txt"), llmsTxt, "utf8");
    writeFileSync(join(rootDir, "llms-full.txt"), llmsFullTxt, "utf8");
    writeFileSync(join(rootDir, "feed.xml"), feedXml, "utf8");
  }

  return { main, posts, sitemapXml, llmsTxt, llmsFullTxt, feedXml };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const { main, posts } = generateSeoFiles();
  console.log(`sitemap.xml: ${main.length + posts.length} URLs`);
  console.log(`feed.xml: ${posts.length} posts`);
  console.log(`llms.txt + llms-full.txt: ${main.length} pages, ${posts.length} posts`);
}

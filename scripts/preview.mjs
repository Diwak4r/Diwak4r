// Local preview of the static site. Sends no-store, so the browser never shows an old copy.
// Usage: node scripts/preview.mjs [port]
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.argv[2]) || 4300;
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

createServer(async (req, res) => {
  let status = 200;
  let file = ROOT;
  try {
    const path = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    file = resolve(join(ROOT, path));
    if (!(file + sep).startsWith(ROOT + sep) || /[\\/]\./.test(file.slice(ROOT.length))) throw new Error("blocked");
    if ((await stat(file)).isDirectory()) {
      if (!path.endsWith("/")) {
        res.writeHead(301, { Location: `${path}/` }).end();
        return;
      }
      file = join(file, "index.html");
    }
    await stat(file);
  } catch {
    status = 404;
    file = join(ROOT, "404.html");
  }
  const type = TYPES[extname(file)] || "application/octet-stream";
  const headers = { "Content-Type": type, "Cache-Control": "no-store" };
  let body = await readFile(file);
  // Compress text like the live host does, so speed checks are realistic
  if (/text|json|xml/.test(type) && /gzip/.test(req.headers["accept-encoding"] || "")) {
    body = gzipSync(body);
    headers["Content-Encoding"] = "gzip";
  }
  res.writeHead(status, headers).end(body);
}).listen(PORT, "127.0.0.1", () => console.log(`Preview: http://127.0.0.1:${PORT}/`));

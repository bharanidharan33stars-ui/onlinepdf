// Minimal static file server for the exported site in `out/`.
// Usage: npm run build && npm start        (PORT=3000 is the default)
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../out/", import.meta.url));
const port = Number(process.env.PORT || 3000);

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".pdf": "application/pdf",
};

async function isFile(path) {
  try {
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

async function resolveFile(pathname) {
  const safePath = normalize(join(root, pathname));
  if (!safePath.startsWith(root.endsWith(sep) ? root : root + sep)) return null;
  const candidates = [];
  if (pathname.endsWith("/")) candidates.push(join(safePath, "index.html"));
  else {
    candidates.push(safePath, `${safePath}.html`, join(safePath, "index.html"));
  }
  for (const candidate of candidates) {
    if (await isFile(candidate)) return candidate;
  }
  return null;
}

createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end("Bad request");
    return;
  }
  try {
    const file = await resolveFile(pathname);
    if (!file) {
      const notFound = await readFile(join(root, "404.html"));
      res.writeHead(404, { "Content-Type": TYPES[".html"] }).end(notFound);
      return;
    }
    const body = await readFile(file);
    res.writeHead(200, { "Content-Type": TYPES[extname(file).toLowerCase()] ?? "application/octet-stream" }).end(body);
  } catch {
    res.writeHead(500).end("Internal error");
  }
}).listen(port, () => {
  console.log(`Serving out/ at http://localhost:${port}`);
});

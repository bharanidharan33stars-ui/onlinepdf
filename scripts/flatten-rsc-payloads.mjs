// Next.js' static export writes client-navigation payloads into folders such as
//   out/editor/__next.editor/__PAGE__.txt
//   out/tools/merge-pdf/__next.tools/$d$slug/__PAGE__.txt
// while the client prefetches the dotted form:
//   /editor/__next.editor.__PAGE__.txt
//   /tools/merge-pdf/__next.tools$d$slug.__PAGE__.txt
// Plain static hosts (Cloudflare Pages included) cannot map one to the other, so the
// prefetch 404s. Copy every nested payload to its dotted sibling after the build.
import { copyFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const outDir = fileURLToPath(new URL("../out/", import.meta.url));
let copied = 0;

async function collectFiles(dir, prefix = "") {
  const files = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) files.push(...(await collectFiles(join(dir, entry.name), relative)));
    else files.push(relative);
  }
  return files;
}

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const full = join(dir, entry.name);
    if (entry.name.startsWith("__next.")) {
      for (const relative of await collectFiles(full)) {
        const dotted = `${entry.name}.${relative.replaceAll("/", ".")}`;
        await copyFile(join(full, relative), join(dir, dotted));
        copied += 1;
      }
    } else {
      await walk(full);
    }
  }
}

await walk(outDir);
console.log(`flatten-rsc-payloads: copied ${copied} payload file(s).`);

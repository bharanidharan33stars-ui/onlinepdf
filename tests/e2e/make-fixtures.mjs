// Generates the PDF/image fixtures used by the e2e scripts into tests/e2e/artifacts/.
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";
import { PDFDocument, StandardFonts, degrees, rgb } from "@cantoo/pdf-lib";

const outDir = fileURLToPath(new URL("./artifacts/", import.meta.url));
await mkdir(outDir, { recursive: true });

async function makePdf(path, pageCount, { rotateSecond = false } = {}) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  for (let i = 0; i < pageCount; i += 1) {
    const page = doc.addPage([595.28, 841.89]);
    if (rotateSecond && i === 1) page.setRotation(degrees(90));
    page.drawText(`Sample document - page ${i + 1}`, { x: 60, y: 760, size: 24, font: bold, color: rgb(0.06, 0.09, 0.16) });
    page.drawText("The quick brown fox jumps over the lazy dog.", { x: 60, y: 720, size: 12, font, color: rgb(0.2, 0.2, 0.2) });
    for (let line = 0; line < 8; line += 1) {
      page.drawText(`Line ${line + 1}: lorem ipsum dolor sit amet, consectetur adipiscing elit.`, {
        x: 60,
        y: 660 - line * 22,
        size: 11,
        font,
        color: rgb(0.25, 0.25, 0.25),
      });
    }
  }
  await writeFile(path, await doc.save());
}

// --- Minimal PNG encoder (solid RGBA square) --------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

function makePng(size, [r, g, b, a]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const row = Buffer.alloc(1 + size * 4);
  for (let x = 0; x < size; x += 1) row.set([r, g, b, a], 1 + x * 4);
  const raw = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

await makePdf(join(outDir, "sample.pdf"), 3, { rotateSecond: true });
await makePdf(join(outDir, "large.pdf"), 40);
await writeFile(join(outDir, "broken.pdf"), "this is definitely not a pdf");
await writeFile(join(outDir, "stamp.png"), makePng(64, [37, 99, 235, 255]));

console.log(`Fixtures written to ${outDir}`);

// Generates the app icons (SVG + PNGs) from a few rectangles, with no image dependencies.
// Run once with `npm run icons`; the outputs are committed in src/.
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const BG = [0x5e, 0x81, 0xac]; // nord10
const FG = [0xec, 0xef, 0xf4]; // nord6

// Dumbbell on a 100×100 grid: [x, y, w, h, radius]. Kept inside the maskable safe zone.
const RECTS = [
  [24, 47, 52, 6, 1],
  [29, 32, 8, 36, 2.5],
  [63, 32, 8, 36, 2.5],
  [22, 39, 6, 22, 2],
  [72, 39, 6, 22, 2],
];

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#5e81ac"/>${RECTS.map(
  ([x, y, w, h, r]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="#eceff4"/>`
).join("")}</svg>\n`;
writeFileSync("src/icon.svg", svg);

function inside(px, py) {
  return RECTS.some(([x, y, w, h, r]) => {
    if (px < x || px > x + w || py < y || py > y + h) return false;
    const cx = Math.min(Math.max(px, x + r), x + w - r);
    const cy = Math.min(Math.max(py, y + r), y + h - r);
    return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
  });
}

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const c = Buffer.alloc(4);
  c.writeUInt32BE(crc(td));
  return Buffer.concat([len, td, c]);
};

function png(size) {
  const SS = 4; // supersampling for anti-aliased edges
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let hits = 0;
      for (let sy = 0; sy < SS; sy++)
        for (let sx = 0; sx < SS; sx++)
          if (inside(((x + (sx + 0.5) / SS) / size) * 100, ((y + (sy + 0.5) / SS) / size) * 100)) hits++;
      const t = hits / (SS * SS);
      const o = y * (size * 3 + 1) + 1 + x * 3;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.round(BG[i] + (FG[i] - BG[i]) * t);
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// Full-bleed squares: iOS rounds its own corners and maskable icons get cropped by the OS.
for (const s of [180, 192, 512]) writeFileSync(`src/icon-${s}.png`, png(s));
console.log("icons written");

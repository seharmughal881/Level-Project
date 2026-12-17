// Generates the PWA launcher icons from code: no image library, no binary assets to track.
// The existing /icons/icon-192.png and icon-512.png are the letterboxed wordmark, which an
// Android launcher crops badly and iOS renders on a transparent (black) tile. These are the
// icons an installed app actually shows:
//   icon-maskable-512.png  full-bleed brand tile, artwork inside the 80% safe circle
//   icon-maskable-192.png  the same at launcher size
//   apple-touch-icon.png   180x180, opaque (iOS does not composite transparency)
// Run: node scripts/make-icons.mjs
import { deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const OUT = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "icons");

const BRAND = [47, 133, 90]; // #2f855a
const WHITE = [255, 255, 255];
const ACCENT = [154, 230, 180]; // #9ae6b4

/* ---------- a tiny RGBA canvas ---------- */
function canvas(size) {
  const px = new Uint8Array(size * size * 4);
  const put = (x, y, [r, g, b], a = 255) => {
    if (x < 0 || y < 0 || x >= size || y >= size) return;
    const i = (y * size + x) * 4;
    const na = a / 255;
    px[i] = Math.round(px[i] * (1 - na) + r * na);
    px[i + 1] = Math.round(px[i + 1] * (1 - na) + g * na);
    px[i + 2] = Math.round(px[i + 2] * (1 - na) + b * na);
    px[i + 3] = Math.max(px[i + 3], a);
  };
  return {
    size,
    px,
    put,
    /** Anti-aliased rounded rectangle via a signed-distance test, sampled 3x3 per pixel. */
    rect(x, y, w, h, color, radius = 0) {
      const x0 = Math.floor(x) - 1, y0 = Math.floor(y) - 1;
      const x1 = Math.ceil(x + w) + 1, y1 = Math.ceil(y + h) + 1;
      const cx = x + w / 2, cy = y + h / 2, hw = w / 2, hh = h / 2;
      const r = Math.min(radius, hw, hh);
      for (let py = y0; py < y1; py++) {
        for (let pxx = x0; pxx < x1; pxx++) {
          let hits = 0;
          for (let sy = 0; sy < 3; sy++) {
            for (let sx = 0; sx < 3; sx++) {
              const qx = Math.abs(pxx + (sx + 0.5) / 3 - cx) - (hw - r);
              const qy = Math.abs(py + (sy + 0.5) / 3 - cy) - (hh - r);
              const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
              if (d <= 0) hits++;
            }
          }
          if (hits) put(pxx, py, color, Math.round((hits / 9) * 255));
        }
      }
    },
    fill(color) {
      for (let i = 0; i < px.length; i += 4) { px[i] = color[0]; px[i + 1] = color[1]; px[i + 2] = color[2]; px[i + 3] = 255; }
    },
  };
}

/* ---------- block letterforms: P and T ---------- */
// Each glyph is drawn inside a box of (w x h) at (x, y) with stroke thickness s.
function glyphP(c, x, y, w, h, s, color) {
  c.rect(x, y, s, h, color, s * 0.18);                       // stem
  c.rect(x, y, w, s, color, s * 0.18);                       // top bar
  c.rect(x, y + h * 0.5 - s * 0.5, w, s, color, s * 0.18);   // waist
  c.rect(x + w - s, y, s, h * 0.5 + s * 0.5, color, s * 0.18); // bowl
}
function glyphT(c, x, y, w, h, s, color) {
  c.rect(x, y, w, s, color, s * 0.18);                       // top bar
  c.rect(x + w / 2 - s / 2, y, s, h, color, s * 0.18);       // stem
}

/** The launcher artwork: a PTP monogram over a sheet, sized to a given safe box. */
function drawMark(c, box) {
  const { x, y, w, h } = box;

  // Sheet of paper behind the monogram.
  const sheetW = w * 0.86, sheetH = h * 0.96;
  const sx = x + (w - sheetW) / 2, sy = y + (h - sheetH) / 2;
  c.rect(sx, sy, sheetW, sheetH, WHITE, sheetW * 0.09);

  // Monogram: P T P across the sheet.
  const gap = sheetW * 0.045;
  const gw = (sheetW * 0.74 - gap * 2) / 3;
  const gh = gw * 1.35;
  const s = gw * 0.3;
  const gx = sx + (sheetW - (gw * 3 + gap * 2)) / 2;
  const gy = sy + sheetH * 0.2;
  glyphP(c, gx, gy, gw, gh, s, BRAND);
  glyphT(c, gx + gw + gap, gy, gw, gh, s, BRAND);
  glyphP(c, gx + (gw + gap) * 2, gy, gw, gh, s, BRAND);

  // Two ruled lines under the monogram, the second shorter: "a paper", at a glance.
  const lineH = Math.max(2, sheetH * 0.045);
  const ly = gy + gh + sheetH * 0.12;
  c.rect(sx + sheetW * 0.15, ly, sheetW * 0.7, lineH, ACCENT, lineH / 2);
  c.rect(sx + sheetW * 0.15, ly + lineH * 2.1, sheetW * 0.45, lineH, ACCENT, lineH / 2);
}

/* ---------- PNG encoding ---------- */
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
const crc32 = (buf) => {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
function chunk(type, data) {
  const out = Buffer.alloc(8 + data.length + 4);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  Buffer.from(data).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePng(size, px) {
  const stride = size * 4;
  const raw = Buffer.alloc((stride + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (stride + 1)] = 0; // filter: none — these are flat-colour icons, it compresses fine
    Buffer.from(px.buffer, y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;  // bit depth
  ihdr[9] = 6;  // colour type: RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

/* ---------- the icons ---------- */
function maskable(size) {
  const c = canvas(size);
  c.fill(BRAND);
  // Maskable safe zone: a circle of 40% radius. Keep the artwork inside its inscribed square.
  const safe = size * 0.56;
  drawMark(c, { x: (size - safe) / 2, y: (size - safe) / 2, w: safe, h: safe });
  return encodePng(size, c.px);
}
function appleTouch(size) {
  const c = canvas(size);
  c.fill(BRAND); // opaque: iOS flattens transparency to black
  const safe = size * 0.68; // iOS masks to a rounded square, so the artwork can be larger
  drawMark(c, { x: (size - safe) / 2, y: (size - safe) / 2, w: safe, h: safe });
  return encodePng(size, c.px);
}

const files = [
  ["icon-maskable-512.png", maskable(512)],
  ["icon-maskable-192.png", maskable(192)],
  ["apple-touch-icon.png", appleTouch(180)],
];
for (const [name, buf] of files) {
  writeFileSync(join(OUT, name), buf);
  console.log(`${name}  ${(buf.length / 1024).toFixed(1)} KB`);
}

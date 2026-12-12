/**
 * Generates the placeholder extension icons (PNG, no external deps).
 * Run `npm run icons` after changing the brand colours; the output is committed
 * so a fresh clone can build without running this script.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "src", "extension", "public", "icons");

const SIZES = [16, 32, 48, 128];
const SUPERSAMPLE = 4;

const BG_TOP = [0x3a, 0x7a, 0x64];
const BG_BOTTOM = [0x1f, 0x4b, 0x3c];
const PAGE_LIGHT = [0xf7, 0xf3, 0xe8];
const PAGE_SHADE = [0xe9, 0xe1, 0xce];
const GOLD = [0xe3, 0xb5, 0x62];

const LEFT_PAGE = [
  [0.24, 0.33],
  [0.47, 0.29],
  [0.47, 0.69],
  [0.24, 0.73],
];
const RIGHT_PAGE = [
  [0.53, 0.29],
  [0.76, 0.33],
  [0.76, 0.73],
  [0.53, 0.69],
];
const BOOKMARK = [
  [0.6, 0.29],
  [0.665, 0.29],
  [0.665, 0.47],
  [0.6325, 0.42],
  [0.6, 0.47],
];

function insideRoundedSquare(x, y) {
  const radius = 0.22;
  const cx = Math.min(Math.max(x, radius), 1 - radius);
  const cy = Math.min(Math.max(y, radius), 1 - radius);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius + 1e-9;
}

function insidePolygon(x, y, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    const crosses = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (crosses) inside = !inside;
  }
  return inside;
}

function render(size) {
  const scale = SIZES.includes(size) ? SUPERSAMPLE : 1;
  const n = size * scale;
  const pixels = new Float64Array(n * n * 4);

  for (let py = 0; py < n; py += 1) {
    for (let px = 0; px < n; px += 1) {
      const x = (px + 0.5) / n;
      const y = (py + 0.5) / n;
      const offset = (py * n + px) * 4;

      if (!insideRoundedSquare(x, y)) continue;

      const t = y;
      const bg = BG_TOP.map((value, index) => Math.round(value + (BG_BOTTOM[index] - value) * t));

      let color = bg;
      if (insidePolygon(x, y, LEFT_PAGE)) color = PAGE_LIGHT;
      else if (insidePolygon(x, y, RIGHT_PAGE)) color = PAGE_SHADE;
      else if (insidePolygon(x, y, BOOKMARK)) color = GOLD;

      pixels[offset] = color[0];
      pixels[offset + 1] = color[1];
      pixels[offset + 2] = color[2];
      pixels[offset + 3] = 255;
    }
  }

  // Box-filter down to the target size.
  const rgba = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < scale; sy += 1) {
        for (let sx = 0; sx < scale; sx += 1) {
          const offset = ((y * scale + sy) * n + (x * scale + sx)) * 4;
          const alpha = pixels[offset + 3] / 255;
          r += pixels[offset] * alpha;
          g += pixels[offset + 1] * alpha;
          b += pixels[offset + 2] * alpha;
          a += alpha;
        }
      }
      const offset = (y * size + x) * 4;
      rgba[offset] = a > 0 ? Math.round(r / a) : 0;
      rgba[offset + 1] = a > 0 ? Math.round(g / a) : 0;
      rgba[offset + 2] = a > 0 ? Math.round(b / a) : 0;
      rgba[offset + 3] = Math.round((a / (scale * scale)) * 255);
    }
  }

  return encodePng(size, rgba);
}

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const typeBuffer = Buffer.from(type, "ascii");
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([length, typeBuffer, data, crc]);
}

function encodePng(size, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = size * 4 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y += 1) {
    raw[y * stride] = 0; // filter: none
    rgba.copy(raw, y * stride + 1, y * size * 4, (y + 1) * size * 4);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

mkdirSync(outDir, { recursive: true });
for (const size of SIZES) {
  const file = path.join(outDir, `icon-${size}.png`);
  writeFileSync(file, render(size));
  console.log(`wrote ${path.relative(root, file)}`);
}

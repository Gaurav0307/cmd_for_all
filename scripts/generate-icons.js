'use strict';

// Pure Node.js PNG generator (zero external dependencies) for crisp PWA icons.
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const OUT_DIR = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(OUT_DIR, { recursive: true });

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePNG(width, height, rgba) {
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function sdRoundedBox(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sdSegment(px, py, ax, ay, bx, by) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h);
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function blend(dst, idx, r, g, b, alpha) {
  const a = Math.max(0, Math.min(1, alpha));
  const inv = 1 - a;
  dst[idx] = Math.round(dst[idx] * inv + r * a);
  dst[idx + 1] = Math.round(dst[idx + 1] * inv + g * a);
  dst[idx + 2] = Math.round(dst[idx + 2] * inv + b * a);
  dst[idx + 3] = 255;
}

function renderIcon(size, maskable = false) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = size / 512;
  const aa = 1.25 / scale;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / scale;
      const v = (y + 0.5) / scale;
      const idx = (y * size + x) * 4;

      // Subtle diagonal dark gradient background
      const t = (u + v) / 1024;
      buf[idx] = Math.round(mix(15, 9, t));
      buf[idx + 1] = Math.round(mix(23, 13, t));
      buf[idx + 2] = Math.round(mix(42, 20, t));
      buf[idx + 3] = 255;

      // Outer rounded mask only for non-maskable icons
      if (!maskable) {
        const outer = sdRoundedBox(u, v, 256, 256, 256, 256, 108);
        if (outer > 0) {
          buf[idx + 3] = 0;
          continue;
        }
      }

      // Inner terminal window card (shrunk slightly for maskable safe zone)
      const inset = maskable ? 0.78 : 1.0;
      const lu = 256 + (u - 256) / inset;
      const lv = 256 + (v - 256) / inset;

      const win = sdRoundedBox(lu, lv, 256, 256, 212, 188, 44);
      if (win < aa) {
        const winAlpha = Math.max(0, Math.min(1, 0.5 - win / aa));
        blend(buf, idx, 17, 24, 39, winAlpha);

        // Top window header bar
        if (lv < 136) {
          blend(buf, idx, 26, 36, 51, winAlpha);
        }

        // Border stroke
        const borderDist = Math.abs(win + 5);
        if (borderDist < 5.5) {
          const ba = Math.max(0, Math.min(1, (5.5 - borderDist) / 2.2)) * winAlpha;
          blend(buf, idx, 36, 50, 68, ba);
        }

        // Window dots
        const dots = [
          { cx: 96, r: 251, g: 113, b: 133 },
          { cx: 132, r: 251, g: 191, b: 36 },
          { cx: 168, r: 52, g: 211, b: 153 },
        ];
        for (const d of dots) {
          const dd = Math.hypot(lu - d.cx, lv - 102) - 11;
          if (dd < aa) {
            blend(buf, idx, d.r, d.g, d.b, Math.max(0, Math.min(1, 0.5 - dd / aa)) * winAlpha);
          }
        }

        // Chevron ">" prompt glyph
        const d1 = sdSegment(lu, lv, 128, 224, 218, 286) - 17;
        const d2 = sdSegment(lu, lv, 218, 286, 128, 348) - 17;
        const chev = Math.min(d1, d2);
        if (chev < aa) {
          const gt = Math.max(0, Math.min(1, (lv - 210) / 140));
          const cr = Math.round(mix(56, 2, gt));
          const cg = Math.round(mix(189, 132, gt));
          const cb = Math.round(mix(248, 199, gt));
          blend(buf, idx, cr, cg, cb, Math.max(0, Math.min(1, 0.5 - chev / aa)));
        }

        // Cursor bar "_"
        const bar = sdRoundedBox(lu, lv, 318, 339, 66, 15, 15);
        if (bar < aa) {
          blend(buf, idx, 52, 211, 153, Math.max(0, Math.min(1, 0.5 - bar / aa)));
        }
      }
    }
  }

  return encodePNG(size, size, buf);
}

const targets = [
  { file: 'icon-192.png', size: 192, maskable: false },
  { file: 'icon-512.png', size: 512, maskable: false },
  { file: 'maskable-512.png', size: 512, maskable: true },
  { file: 'apple-touch-icon.png', size: 180, maskable: true },
];

for (const t of targets) {
  const png = renderIcon(t.size, t.maskable);
  const full = path.join(OUT_DIR, t.file);
  fs.writeFileSync(full, png);
  console.log(`Generated ${t.file} (${t.size}x${t.size}, ${png.length} bytes)`);
}

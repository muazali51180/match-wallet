import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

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
  const crcVal = crc32(Buffer.concat([typeBuf, data]));
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crcVal, 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIconPng(size, fullBleed = false) {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const scale = size / 64;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (1 + size * 4);
    raw[rowStart] = 0;
    const gy = (y + 0.5) / scale;

    for (let x = 0; x < size; x++) {
      const gx = (x + 0.5) / scale;
      let r = 0,
        g = 0,
        b = 0,
        a = 255;

      const rad = fullBleed ? 0 : 14;
      const qx = rad > 0 ? Math.max(rad - gx, 0, gx - (64 - rad)) : 0;
      const qy = rad > 0 ? Math.max(rad - gy, 0, gy - (64 - rad)) : 0;
      const rectDist = rad > 0 ? Math.hypot(qx, qy) - rad : -10;

      if (rectDist > 0.6) {
        a = 0;
      } else {
        if (rectDist > -0.6) {
          a = Math.round(255 * Math.max(0, Math.min(1, 0.5 - rectDist)));
        }
        const t = (gx + gy) / 128;
        r = Math.round(26 * (1 - t) + 10 * t);
        g = Math.round(154 * (1 - t) + 90 * t);
        b = Math.round(92 * (1 - t) + 55 * t);

        const bdx = gx - 30;
        const bdy = gy - 30;
        const ballDist = Math.hypot(bdx, bdy);
        if (ballDist <= 17.4) {
          const shade = Math.max(0.7, 1.08 - Math.hypot(bdx + 5, bdy + 6) / 36);
          r = Math.min(255, Math.round(230 * shade));
          g = Math.min(255, Math.round(52 * shade));
          b = Math.min(255, Math.round(66 * shade));

          const seam1 = Math.abs(Math.hypot(gx - 12, gy - 30) - 13.5);
          const seam2 = Math.abs(Math.hypot(gx - 48, gy - 30) - 13.5);
          const dash = Math.floor(gy / 2.6) % 2 === 0;
          if (dash && (seam1 < 1.15 || seam2 < 1.15) && ballDist < 15.8) {
            r = 255;
            g = 232;
            b = 235;
          }
        }

        const cdx = gx - 46;
        const cdy = gy - 46;
        const cDist = Math.hypot(cdx, cdy);
        if (cDist <= 13.2 && cDist > 11.0) {
          r = 10;
          g = 90;
          b = 55;
        } else if (cDist <= 11.0) {
          r = 194;
          g = 245;
          b = 66;

          const segDist = (px, py, x1, y1, x2, y2) => {
            const vx = x2 - x1;
            const vy = y2 - y1;
            const wx = px - x1;
            const wy = py - y1;
            const u = Math.max(0, Math.min(1, (wx * vx + wy * vy) / (vx * vx + vy * vy)));
            return Math.hypot(px - (x1 + u * vx), py - (y1 + u * vy));
          };
          const dCheck = Math.min(
            segDist(gx, gy, 41.5, 46.0, 44.8, 49.3),
            segDist(gx, gy, 44.8, 49.3, 51.0, 43.0)
          );
          if (dCheck <= 1.45) {
            r = 16;
            g = 33;
            b = 10;
          }
        }
      }

      const off = rowStart + 1 + x * 4;
      raw[off] = r;
      raw[off + 1] = g;
      raw[off + 2] = b;
      raw[off + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const root = process.cwd();
fs.mkdirSync(path.join(root, 'public'), { recursive: true });
fs.mkdirSync(path.join(root, 'docs', 'screenshots'), { recursive: true });

// Full-bleed square for iOS Home Screen (no black corners) + maskable Android PWA
fs.writeFileSync(path.join(root, 'public', 'apple-touch-icon.png'), renderIconPng(180, true));
fs.writeFileSync(path.join(root, 'public', 'icon-192.png'), renderIconPng(192, false));
fs.writeFileSync(path.join(root, 'public', 'icon-512.png'), renderIconPng(512, true));
fs.writeFileSync(path.join(root, 'docs', 'app-icon.png'), renderIconPng(256, false));

console.log('Generated iPhone & Android PWA icons successfully!');

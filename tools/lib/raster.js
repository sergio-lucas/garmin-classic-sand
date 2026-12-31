'use strict';
const fs = require('fs');
const path = require('path');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');
const { FACE_DIR } = require('./paths');
const FONT_DIR = path.join(FACE_DIR, 'assets', 'fonts');
// The number at the end of a font's file name is its weight.
for (const file of fs.readdirSync(FONT_DIR)) { const m = /-(\d+)\.ttf$/.exec(file); if (m) GlobalFonts.registerFromPath(path.join(FONT_DIR, file), `CS${m[1]}`); }
const font = (weight, px) => `${px}px CS${weight}`;

const TO_LIN = Float32Array.from({ length: 256 }, (_, i) => { const v = i / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const toLin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toSrgb = (v) => 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** Area-average downsample in linear light, premultiplied by alpha. Returns float RGBA (sRGB 0..255). */
function downsample(canvas, k) {
  const W = canvas.width, w = W / k, h = canvas.height / k;
  const src = canvas.getContext('2d').getImageData(0, 0, W, canvas.height).data;
  const out = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let r = 0, g = 0, b = 0, a = 0;
    for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) {
      const p = ((y * k + j) * W + x * k + i) * 4, al = src[p + 3] / 255;
      r += TO_LIN[src[p]] * al; g += TO_LIN[src[p + 1]] * al; b += TO_LIN[src[p + 2]] * al; a += al;
    }
    const o = (y * w + x) * 4;
    if (a > 0) { out[o] = toSrgb(r / a); out[o + 1] = toSrgb(g / a); out[o + 2] = toSrgb(b / a); }
    out[o + 3] = (a / (k * k)) * 255;
  }
  return { data: out, w, h };
}

const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22,
  3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
/**
 * Blue noise (void and cluster), 64 x 64 thresholds from 0 to 1. With only four levels per channel an
 * ordered pattern shows as a grid; this looks like fine even grain. A pixel's threshold depends only on
 * its place on the screen, so separately made pieces of the dial still match.
 */
const NOISE = 64;
let blueNoise = null;
function noise(x, y) {
  if (!blueNoise) {
    const n = NOISE * NOISE, energy = new Float64Array(n), rank = new Float32Array(n).fill(-1);
    const add = (p) => {
      const px = p % NOISE, py = (p - px) / NOISE;
      for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) energy[((py + dy + NOISE) % NOISE) * NOISE + ((px + dx + NOISE) % NOISE)] += Math.exp(-(dx * dx + dy * dy) / 4.5);
    };
    for (let k = 0, p = 0; k < n; k++) {
      rank[p] = (k + 0.5) / n; add(p);
      let best = Infinity; for (let i = 0; i < n; i++) if (rank[i] < 0 && energy[i] < best) { best = energy[i]; p = i; }
    }
    blueNoise = rank;
  }
  return blueNoise[(y % NOISE) * NOISE + (x % NOISE)];
}

/** Highest level per channel. MIP panels show 64 colors: 0x00, 0x55, 0xAA or 0xFF in each channel. */
const PALETTES = { rgb565: [31, 63, 31], mip64: [3, 3, 3] };
/**
 * Quantize to a panel's palette. Ordered dithering hides banding; turn it off for small artwork.
 * x, y: where the image sits on the screen, so its dithering lines up with the dial's.
 * hardAlpha makes every pixel fully opaque or fully clear, for panels that cannot blend bitmaps.
 */
function toCanvas({ data, w, h }, { palette = null, dither = true, hardAlpha = false, x: ox = 0, y: oy = 0 } = {}) {
  const levels = palette && PALETTES[palette];
  const c = createCanvas(w, h), ctx = c.getContext('2d'), img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const o = (y * w + x) * 4, t = (BAYER[((y + oy) & 7) * 8 + ((x + ox) & 7)] + 0.5) / 64 - 0.5;
    for (let i = 0; i < 3; i++) {
      let v = data[o + i];
      if (dither && palette === 'mip64') {
        // Mix the two nearest levels by light, not by number, so the average keeps the color.
        // All channels share the threshold: separate ones leave pink and green specks.
        const low = Math.min(2, Math.floor(Math.max(0, v) / 85)), at = (u) => toLin(u / 255), part = (at(v) - at(low * 85)) / (at((low + 1) * 85) - at(low * 85));
        const threshold = noise(x + ox, y + oy);
        v = (low + (part > threshold ? 1 : 0)) * 85;
      } else if (levels) { const n = levels[i]; v = Math.min(n, Math.max(0, Math.round((v / 255) * n + (dither ? t : 0)))) * 255 / n; }
      img.data[o + i] = Math.round(v);
    }
    img.data[o + 3] = hardAlpha ? (data[o + 3] >= 128 ? 255 : 0) : Math.round(data[o + 3]);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}
module.exports = { createCanvas, font, downsample, toCanvas, FONT_DIR };

'use strict';
// Compress the generated PNG resources with pngquant and oxipng. Runs after generate-dial.js, before compiling.
// Usage: node tools/optimize-images.js   (PNG_COLORS=256 keeps more colors in the AMOLED dials)
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { fromCanvas } = require('./lib/png');
const { isMip } = require('./generate-dial');

const { FACE_DIR } = require('./lib/paths');
/** With 64 colors the Atlantic dial shows grey patches; 128 looks the same as the original. */
const COLORS = Number(process.env.PNG_COLORS || 128);

function run(tool, args) {
  const { error, status } = spawnSync(tool, args, { stdio: 'inherit' });
  if (error && error.code === 'ENOENT') throw new Error(`${tool} not found. On macOS: brew install pngquant oxipng`);
  if (error || status !== 0) throw error || new Error(`${tool} failed with exit code ${status}`);
}
const total = (files) => files.reduce((sum, f) => sum + fs.statSync(f).size, 0);

/**
 * Reduce the colors of several pictures with one common palette. The plate covers the emblem on the dial,
 * so both must turn the same color into the same color, or the plate shows as a rectangle.
 */
async function quantize(files, temp) {
  const images = await Promise.all(files.map((f) => loadImage(f))), sheetFile = path.join(temp, 'sheet.png');
  const sheet = createCanvas(Math.max(...images.map((i) => i.width)), images.reduce((h, i) => h + i.height, 0)), ctx = sheet.getContext('2d');
  let y = 0;
  for (const image of images) { ctx.drawImage(image, 0, y); y += image.height; }
  fs.writeFileSync(sheetFile, fromCanvas(sheet, 3));
  // --nofs: no dithering, which would add noise.
  run('pngquant', ['--force', '--ext', '.png', '--speed', '1', '--strip', '--nofs', String(COLORS), '--', sheetFile]);
  const reduced = await loadImage(sheetFile);
  y = 0;
  images.forEach((image, i) => {
    const part = createCanvas(image.width, image.height);
    part.getContext('2d').drawImage(reduced, 0, -y); y += image.height;
    fs.writeFileSync(files[i], fromCanvas(part, 3)); // oxipng stores it with a palette
  });
}

async function main() {
  if (!Number.isInteger(COLORS) || COLORS < 2 || COLORS > 256) throw new Error('PNG_COLORS must be a whole number from 2 to 256');
  // Fonts are left alone: the font compiler needs their 8-bit greyscale format.
  const images = [], groups = new Map();
  for (const dir of fs.readdirSync(FACE_DIR).filter((d) => /^resources(-\d+)?$/.test(d))) {
    const folder = path.join(FACE_DIR, dir, 'drawables'), size = Number(dir.split('-')[1]);
    for (const name of fs.existsSync(folder) ? fs.readdirSync(folder).filter((f) => f.endsWith('.png')) : []) {
      const file = path.join(folder, name), theme = /^(?:dial|plate)_([^_.]+)/.exec(name);
      images.push(file);
      // MIP dials already have the panel's exact colors, so they are only compressed without loss.
      if (theme && size && !isMip(size)) { const key = `${dir}/${theme[1]}`; groups.set(key, [...(groups.get(key) || []), file]); }
    }
  }
  const before = total(images), temp = fs.mkdtempSync(path.join(os.tmpdir(), 'optimize-images-'));
  try { for (const files of groups.values()) await quantize(files, temp); } finally { fs.rmSync(temp, { recursive: true }); }
  if (images.length) run('oxipng', ['--quiet', '-o', '4', '--strip', 'all', '--', ...images]);
  console.log(`optimized ${images.length} images: ${Math.round(before / 1024)} KB -> ${Math.round(total(images) / 1024)} KB`);
}
if (require.main === module) main().catch((e) => { console.error(`error: ${e.message}`); process.exit(1); });

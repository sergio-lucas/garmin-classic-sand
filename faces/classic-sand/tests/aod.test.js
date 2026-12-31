'use strict';
// Measures the Always-On Display at all 720 minutes, using the real AodRenderer.mc.
// Any pixel that is not pure black counts as lit, including faint antialiased edges.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { createWatch, FACE_DIR } = require('../../../tools/lib/device');

const SIZE = 416, N = SIZE * SIZE, DISC = Math.PI * 208 * 208;
const LIMITS = { coverage: 0.05, garminPixels: 0.10, garminLuminance: 0.10, garminMinutes: 3 };
const results = {};

async function measure(settings) {
  const w = (await createWatch({ settings })).sleep();
  const run = new Uint16Array(N), longest = new Uint16Array(N), on = new Uint16Array(N), first = new Uint16Array(N);
  let worst = { lit: 0 }, sum = 0, lum = 0;
  // Two passes, so runs that cross 12:00 are counted
  for (let i = 0; i < 1440; i++) {
    const m = i % 720; w.set({ hour: Math.floor(m / 60), min: m % 60, sec: 0 }).draw();
    const px = w.pixels(); let lit = 0, l = 0;
    for (let p = 0, o = 0; p < N; p++, o += 4) {
      if (px[o] | px[o + 1] | px[o + 2]) {
        lit++; if (i < 720) { on[p]++; l += 0.2126 * px[o] + 0.7152 * px[o + 1] + 0.0722 * px[o + 2]; }
        if (++run[p] > longest[p]) longest[p] = run[p];
      } else run[p] = 0;
    }
    if (i < 720) { sum += lit; lum = Math.max(lum, l / 255 / N); if (lit > worst.lit) worst = { lit, time: `${Math.floor(m / 60) || 12}:${String(m % 60).padStart(2, '0')}` }; }
  }
  const hist = {}; let maxRun = 0, maxOn = 0;
  for (let p = 0; p < N; p++) { if (longest[p]) hist[longest[p]] = (hist[longest[p]] || 0) + 1; maxRun = Math.max(maxRun, longest[p]); maxOn = Math.max(maxOn, on[p]); }
  return {
    minutesTested: 720, worstMinute: worst.time, maxLitPixels: worst.lit,
    maxCoverageOfPanel: worst.lit / N, maxCoverageOfRoundDisplay: worst.lit / DISC, meanCoverageOfRoundDisplay: sum / 720 / DISC,
    maxRelativeLuminance: lum, longestRunMinutes: maxRun, pixelsByLongestRun: hist, highestShareOfTimeLit: maxOn / 720,
  };
}
const cases = { 'sand, sword hands': {}, 'sand, dauphine hands': { HandStyle: 3 }, 'atlantic, sword hands': { Theme: 1 } };
for (const [name, settings] of Object.entries(cases)) test(`AOD, all 720 minutes: ${name}`, { timeout: 300000 }, async () => {
  const r = (results[name] = await measure(settings));
  assert.ok(r.maxCoverageOfRoundDisplay < LIMITS.coverage, `coverage ${(r.maxCoverageOfRoundDisplay * 100).toFixed(2)}%`);
  assert.ok(r.maxRelativeLuminance < LIMITS.garminLuminance);
  assert.ok(r.longestRunMinutes <= LIMITS.garminMinutes, `a pixel stays lit for ${r.longestRunMinutes} minutes in a row: ${JSON.stringify(r.pixelsByLongestRun)}`);
});
test('AOD shows exactly 12 markers on pure black, in the theme color', async () => {
  const w = (await createWatch({ state: { hour: 3, min: 38, sec: 0 } })).sleep(); w.draw();
  const px = w.pixels(), seen = new Uint8Array(N); let blobs = 0;
  const lit = (p) => px[p * 4] > 60;
  for (let p = 0; p < N; p++) {
    const r = Math.hypot((p % SIZE) - 207.5, Math.floor(p / SIZE) - 207.5) / 208;
    if (seen[p] || !lit(p) || r < 0.70) continue;
    const stack = [p]; seen[p] = 1; let inner = 9, area = 0;
    while (stack.length) { const q = stack.pop(); area++; inner = Math.min(inner, Math.hypot((q % SIZE) - 207.5, Math.floor(q / SIZE) - 207.5) / 208); for (const n of [q - 1, q + 1, q - SIZE, q + SIZE]) if (n >= 0 && n < N && lit(n) && !seen[n]) { seen[n] = 1; stack.push(n); } }
    if (inner > 0.66 && area > 30) blobs++;
  }
  assert.strictEqual(blobs, 12);
  const colors = {}; for (let o = 0; o < px.length; o += 4) { const k = [px[o], px[o + 1], px[o + 2]].join(); colors[k] = (colors[k] || 0) + 1; }
  const top = Object.entries(colors).sort((a, b) => b[1] - a[1]);
  assert.strictEqual(top[0][0], '0,0,0'); assert.strictEqual(top[1][0], [0xb6, 0x9b, 0x74].join());
});
test.after(() => fs.writeFileSync(path.join(FACE_DIR, 'previews', 'aod-report.json'), JSON.stringify({ note: 'Measured in the Node preview runtime, not on a watch. Lit means any pixel that is not pure black.', results }, null, 2) + '\n'));

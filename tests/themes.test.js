'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { loadTheme, listThemes, merge } = require('../tools/lib/theme');
const { generate: themesMc } = require('../tools/generate-themes');
const { generate: shapesMc } = require('../tools/generate-hands');
const { fontPlan } = require('../tools/generate-dial');
const { renderDials, renderCap } = require('../tools/lib/dial');

const temp = (files) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'themes-'));
  for (const [id, t] of Object.entries(files)) fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify({ id, ...t }));
  return dir;
};

test('themes inherit recursively and merge nested objects', () => {
  const dir = temp({ a: { hands: { shade: '1', hour: { l: 1, w: 2 } }, k: [1, 2] }, b: { extends: 'a', hands: { hour: { l: 5 } } }, c: { extends: 'b', k: [9] } });
  const c = loadTheme('c', dir);
  assert.deepStrictEqual(c.hands, { shade: '1', hour: { l: 5, w: 2 } });
  assert.deepStrictEqual(c.k, [9]);
});
test('circular and missing parents are rejected', () => {
  assert.throws(() => loadTheme('a', temp({ a: { extends: 'b' }, b: { extends: 'a' } })), /Circular/);
  assert.throws(() => loadTheme('a', temp({ a: { extends: 'nope' } })), /not found/);
});
test('the Sand theme matches the design specification', () => {
  const t = loadTheme('sand');
  assert.deepStrictEqual([t.dial.base, t.dial.accent, t.hands.shade, t.hands.lume, t.hands.seconds, t.aod.foreground, t.aod.background, t.dial.chapterRing.color],
    ['#E4CCA4', '#A23C18', '#302920', '#FFF4DC', '#B24115', '#B69B74', '#000000', '#FFF5D6']);
  assert.deepStrictEqual([t.hands.hour, t.hands.minute], [{ lengthR: 0.56, widthR: 0.099 }, { lengthR: 0.886, widthR: 0.067 }]);
  assert.deepStrictEqual([t.dial.majorMarkers, t.dial.minorMarkers, t.aod.majorMarkers], [12, 48, 12]);
});
test('generated Monkey C and settings are up to date with the JSON', () => {
  const root = path.join(__dirname, '..');
  for (const [file, text] of Object.entries(themesMc())) assert.strictEqual(fs.readFileSync(path.join(root, file), 'utf8'), text, file);
  assert.strictEqual(fs.readFileSync(path.join(root, 'source/generated/Shapes.mc'), 'utf8'), shapesMc());
});

/** Everything a theme produces, at reduced resolution to keep this fast. */
function fingerprint(theme) {
  const dir = temp({ sand: { ...theme, order: 0 } }), t = listThemes(dir)[0], h = crypto.createHash('sha1');
  Object.values(themesMc(dir)).forEach((s) => h.update(s));
  h.update(shapesMc(dir)); h.update(JSON.stringify([fontPlan(t, 416), t.build.sizes]));
  const small = { ...t, build: { ...t.build, supersample: Math.max(1, Math.round(t.build.supersample / 2)) } };
  for (const c of [...Object.values(renderDials(small, 128)), renderCap(small, 416)]) h.update(Buffer.from(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer));
  return h.digest('hex');
}
const leaves = (o, p = []) => Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? leaves(v, [...p, k]) : [[...p, k]]));
function changed(key, v) {
  if (key === 'dial.finish') return 'matte';
  if (key === 'hands.style') return 'champagne_dauphine';
  if (key.endsWith('.silhouette')) return v === 'sword' ? 'dauphine' : 'sword';
  if (key === 'numerals.weight') return 600;
  if (key === 'aod.majorMarkers') return 4;
  if (key === 'build.supersample') return 2;
  if (key === 'lighting.direction') return 90;
  if (Array.isArray(v)) return v.length ? v.slice(1) : [6];
  if (typeof v === 'boolean') return !v;
  if (v === null) return '#123456';
  if (typeof v === 'string') return /^#/.test(v) ? '#' + (parseInt(v.slice(1), 16) ^ 0x3f3f3f).toString(16).padStart(6, '0') : v + 'X';
  return Math.abs(v) < 1e-9 ? 0.1 : v * 1.25;
}
test('every theme property changes the generated output', () => {
  // id, extends and order only identify a theme
  const { extends: _, id: __, order, ...theme } = loadTheme('sand'), before = fingerprint(theme), ignored = [];
  for (const p of leaves(theme)) {
    const key = p.join('.');
    if (key === 'dial.majorMarkers' || key === 'dial.minorMarkers') continue; // must change together, see below
    const patch = p.reduceRight((acc, k) => ({ [k]: acc }), changed(key, p.reduce((o, k) => o[k], theme)));
    if (fingerprint(merge(theme, patch)) === before) ignored.push(key);
  }
  assert.deepStrictEqual(ignored, []);
  assert.notStrictEqual(fingerprint(merge(theme, { dial: { majorMarkers: 6, minorMarkers: 54 } })), before);
  assert.notStrictEqual(fingerprint(merge(theme, { dial: { minorMarkers: 0 } })), before);
});
test('dial rendering is deterministic', () => {
  const { extends: _, id: __, ...theme } = loadTheme('sand');
  assert.strictEqual(fingerprint(theme), fingerprint(theme));
});

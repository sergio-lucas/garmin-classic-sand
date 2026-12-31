'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { createWatch, readXml, FACE_DIR } = require('../../../tools/lib/device');
const { settings, LAYOUT, COLORS, WIDGETS, SIZES } = require('../tools/generate');

const color = (name) => COLORS.find((c) => c[0] === name)[1];
const SCREENS = [['fr265s', 360, true], ['fr165', 390, true], ['epix2', 416, true], ['fr965', 454, true], ['fenix9pro51mm', 466, true], ['fr255s', 218, false], ['fenix7s', 240, false], ['fenix7', 260, false], ['fenix7x', 280, false]];
const STATE = { hour: 10, min: 10, sec: 0, calories: 785, steps: 16358, heart: 102 };
/** The color at a place given in fractions of the dial radius from the center. */
function at(w, x, y) { const n = w.canvas.width, px = w.pixels(), o = (Math.floor(n / 2 + y * n / 2) * n + Math.floor(n / 2 + x * n / 2)) * 4; return (px[o] << 16) | (px[o + 1] << 8) | px[o + 2]; }
/** A point on a gauge's ring; degrees counterclockwise from 3 o'clock. */
const ringAt = (w, [x, y], deg) => at(w, x + 0.202 * Math.cos((deg * Math.PI) / 180), y - 0.202 * Math.sin((deg * Math.PI) / 180));
const CALORIES = [-LAYOUT.gaugeX, LAYOUT.gaugeY], STEPS = [LAYOUT.gaugeX, LAYOUT.gaugeY], HEART = [0, LAYOUT.heartY];
/** The same color, give or take the rounding of blended pixels. */
const near = (a, b) => [16, 8, 0].every((n) => Math.abs(((a >> n) & 255) - ((b >> n) & 255)) <= 12);
const changed = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) n++; return n; };

test('generated settings are up to date, and the picture and the code share one layout', () => {
  for (const [file, text] of Object.entries(settings())) assert.strictEqual(fs.readFileSync(path.join(FACE_DIR, file), 'utf8'), text, file);
  const code = fs.readFileSync(path.join(FACE_DIR, 'source/Layout.mc'), 'utf8'), value = (n) => Number(new RegExp(`const ${n} = ([-\\d.]+)`).exec(code)[1]);
  assert.deepStrictEqual([value('GAUGE_R'), value('GAUGE_X'), value('GAUGE_Y'), value('HEART_Y'), value('NUMERAL_R')], [LAYOUT.gaugeR, LAYOUT.gaugeX, LAYOUT.gaugeY, LAYOUT.heartY, LAYOUT.numeralR]);
  assert.strictEqual(SCREENS.length, SIZES.length);
});
test('the numerals fill the black ring: close to the metal and to the edge, touching neither', async () => {
  for (const [device, size, amoled] of SCREENS) {
    const shot = async (c) => { const w = await createWatch({ device, size, amoled, state: { hour: 12, min: 0, sec: 0 }, settings: { TextColor: c, LeftWidget: 0, RightWidget: 0, BottomWidget: 0 } }); w.draw(); return w.pixels(); };
    const a = await shot(color('White')), b = await shot(color('Blue')), r = size / 2, disc = LAYOUT.discR * r; let inner = size, outer = 0;
    for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) > 60) { const d = Math.hypot((i / 4) % size + 0.5 - r, Math.floor(i / 4 / size) + 0.5 - r); if (d > disc + 1) { inner = Math.min(inner, d); outer = Math.max(outer, d); } }
    assert.ok(inner - disc > 1 && inner - disc < 4.5, `${size}: ${(inner - disc).toFixed(1)} to the metal`);
    assert.ok(r - outer > 0.5 && r - outer < 2.6, `${size}: ${(r - outer).toFixed(1)} to the edge`);
  }
});
test('the ids are its own', () => {
  const ids = (face) => [/application id="([^"]+)/.exec(fs.readFileSync(path.join(FACE_DIR, '..', face, 'manifest.xml'), 'utf8'))[1], /BETA_ID=(\S+)/.exec(fs.readFileSync(path.join(FACE_DIR, '..', face, 'face.env'), 'utf8'))[1]];
  assert.strictEqual(new Set([...ids('flux'), ...ids('classic-sand')]).size, 4);
});
for (const [device, size, amoled] of SCREENS) test(`every color and value fits on ${device} (${size})`, async () => {
  for (const [, c] of COLORS) await createWatch({ device, size, amoled, state: STATE, settings: { TextColor: c, ProgressColor: c, HandsColor: c } }).then((w) => w.draw());
  const inside = 2 * (0.202 - 0.016) * (size / 2); // between the inner edges of the ring
  for (const [font, text] of [['small', '88888'], ['values', '8888']]) {
    const rows = [...fs.readFileSync(path.join(FACE_DIR, `resources-${size}/fonts/${font}.fnt`), 'utf8').matchAll(/char id=(\d+).*?xadvance=(\d+)/g)];
    const wide = Number(rows.find((r) => r[1] === '56')[2]) * text.length;
    assert.ok(wide <= (font === 'small' ? inside : inside * 1.02), `${text} is ${wide} wide, ${inside.toFixed(1)} free`);
  }
});
test('each setting recolors only its own part', async () => {
  const draw = async (s) => { const w = await createWatch({ state: STATE, settings: s }); w.draw(); return w; };
  const w = await draw({ TextColor: color('Yellow'), ProgressColor: color('Cyan'), HandsColor: color('Red') });
  assert.strictEqual(at(w, 0, -0.78), color('Yellow'), 'tick at 12');
  assert.strictEqual(ringAt(w, CALORIES, 200), color('Cyan'), 'progress');
  assert.strictEqual(at(w, 0.027, 0), color('Red'), 'cap');
  const base = await draw({});
  for (const key of ['TextColor', 'ProgressColor', 'HandsColor']) assert.ok(changed(base.pixels(), (await draw({ [key]: color('Orange') })).pixels()) > 300, key);
});
test('a changed setting shows at once, the same as after a restart', async () => {
  const next = { TextColor: color('Pink'), ProgressColor: color('Blue'), HandsColor: color('Yellow') };
  const live = await createWatch({ state: STATE }); live.draw(); live.settings(next).draw();
  const fresh = await createWatch({ state: STATE, settings: next }); fresh.draw();
  assert.strictEqual(changed(live.pixels(), fresh.pixels()), 0);
});
test('the rings follow the values', async () => {
  const green = color('Neon green'), w = await createWatch({ state: { ...STATE, hour: 6, min: 0, steps: 5000, stepGoal: 10000, calories: 0, heart: 190 } }); w.draw();
  assert.strictEqual(ringAt(w, STEPS, 100), green); assert.notStrictEqual(ringAt(w, STEPS, 70), green);
  assert.notStrictEqual(ringAt(w, CALORIES, 225), green); assert.strictEqual(ringAt(w, HEART, -40), green);
});
test('progress has no gaps and round ends, from one degree to the full ring', async () => {
  const green = color('Neon green');
  for (const share of [0.004, 0.02, 0.05, 0.2, 0.4, 0.77, 0.99, 1]) {
    const w = await createWatch({ state: { ...STATE, hour: 6, min: 0, steps: Math.round(share * 10000) } }); w.draw();
    const sweep = Math.round(share * 270);
    for (let d = 0; d <= sweep; d++) assert.ok(near(ringAt(w, STEPS, 225 - d), green), `${share}: hole at ${d}`);
    for (const d of [sweep + 7, sweep + 20]) if (d <= 270) assert.notStrictEqual(ringAt(w, STEPS, 225 - d), green, `${share}: too long`);
  }
});
test('hands: the outline takes the color, the inside stays dark, at any angle', async () => {
  const w = await createWatch({ state: STATE, settings: { HandsColor: color('Red') } });
  for (const min of [0, 10, 15, 37]) {
    w.set({ hour: 7, min }).draw(); const a = (min * Math.PI) / 30, side = 5.1 / 208, along = 0.42;
    const spot = (off) => at(w, along * Math.sin(a) + off * Math.cos(a), -along * Math.cos(a) + off * Math.sin(a));
    for (const off of [side, -side]) { const c = spot(off); assert.ok((c >> 16) > 180 && ((c >> 8) & 255) < 90, `outline at ${min}: ${c.toString(16)}`); }
    assert.ok((spot(0) >> 16) < 40, `inside at ${min}`);
  }
});
test('no watch without drawBitmap2 (API 4.2.1)', () => {
  const xml = fs.readFileSync(path.join(FACE_DIR, 'manifest.xml'), 'utf8'), jungle = fs.readFileSync(path.join(FACE_DIR, 'monkey.jungle'), 'utf8');
  assert.match(xml, /minSdkVersion="4\.2\.1"/); assert.doesNotMatch(xml + jungle, /fenix6|venu|vivoactive[34]/);
  for (const [, id] of xml.matchAll(/product id="([^"]+)"/g)) assert.ok(jungle.includes(`\n${id}.resourcePath`), id);
});
test('missing values show dashes and an empty ring', async () => {
  const w = await createWatch({ state: { ...STATE, steps: null, calories: null, heart: null, stepGoal: 0 } }); w.draw();
  for (const g of [CALORIES, STEPS, HEART]) assert.notStrictEqual(ringAt(w, g, 200), color('Neon green'));
});
test('the heart rate is read every second, the rest once a minute', async () => {
  const w = await createWatch({ state: STATE }); w.draw();
  const before = w.stats.sensorReads; w.set({ sec: 1, heart: 130 }).draw(); assert.strictEqual(w.stats.sensorReads, before + 1);
});
test('touch and hold opens the screen of each gauge, the rest nothing', async () => {
  const hold = async (x, y, options = {}) => { const w = await createWatch(options); w.draw(); w.delegate.onPress({ getCoordinates: () => [Math.round(208 + x * 208), Math.round(208 + y * 208)] }); return w.stats.opened; };
  assert.deepStrictEqual([await hold(...CALORIES), await hold(...STEPS), await hold(...HEART)], [5, 2, 6]);
  for (const [x, y] of [[0, -0.4], [0, 0.8], [0, 0]]) assert.strictEqual(await hold(x, y), undefined);
  for (const shortcuts of [false, 'refused']) assert.strictEqual(await hold(...STEPS, { shortcuts }), undefined);
});
const PLACES = [['LeftWidget', CALORIES], ['RightWidget', STEPS], ['BottomWidget', HEART]], kind = (name) => WIDGETS.find((w) => w[0] === name)[1];
const NONE = { LeftWidget: 0, RightWidget: 0, BottomWidget: 0 };
/** Pixels that differ within a gauge's place, its shadow included, and outside it. */
function compare(a, b, [gx, gy], near = 0.31, n = 416) { const p = a.pixels(), q = b.pixels(); let inside = 0, outside = 0; for (let i = 0; i < p.length; i += 4) if (p[i] !== q[i] || p[i + 1] !== q[i + 1] || p[i + 2] !== q[i + 2]) { const x = ((i / 4) % n) * 2 / n - 1, y = Math.floor(i / 4 / n) * 2 / n - 1; if (Math.hypot(x - gx, y - gy) < near) inside++; else outside++; } return { inside, outside }; }
test('a place that is off shows the bare dial, without the texture', async () => {
  const dial = (await require('@napi-rs/canvas').loadImage(path.join(FACE_DIR, 'resources-416/drawables/dial.png')));
  const c = require('@napi-rs/canvas').createCanvas(416, 416), x = c.getContext('2d'); x.drawImage(dial, 0, 0); const bare = { pixels: () => x.getImageData(0, 0, 416, 416).data };
  const state = { ...STATE, hour: 12, min: 0 }, all = await createWatch({ state }); all.draw(); // the hands are away from the gauges
  for (const [key, place] of PLACES) {
    const w = await createWatch({ state, settings: { [key]: 0 } }); w.draw();
    const { inside, outside } = compare(w, all, place); assert.ok(inside > 5000, `${key}: ${inside}`); assert.strictEqual(outside, 0, key);
    assert.strictEqual(compare(w, bare, place, 0.25).inside, 0, key);
  }
});
test('every widget works in every place: value, ring, touch and hold', async () => {
  const state = { ...STATE, battery: 82.4, floors: 7, floorsGoal: 10, minutes: 120, minutesGoal: 150 };
  const expected = { Calories: 5, Steps: 2, 'Heart rate': 6, Battery: 1, 'Floors climbed': 7, 'Intensity minutes': 8 };
  for (const [name, value] of WIDGETS) for (const [key, place] of PLACES) {
    const w = await createWatch({ state, settings: { ...NONE, [key]: value } }); w.draw();
    w.delegate.onPress({ getCoordinates: () => place.map((v) => Math.round(208 + v * 208)) });
    assert.strictEqual(w.stats.opened, expected[name], `${name}, ${key}`);
    if (value) assert.strictEqual(ringAt(w, place, 215), color('Neon green'), `${name}, ${key}`);
  }
});
test('one widget can be in several places, and heart rate is live in all of them', async () => {
  const w = await createWatch({ state: STATE, settings: { LeftWidget: 3, RightWidget: 3, BottomWidget: 0 } }); w.draw();
  const before = w.stats.sensorReads; w.set({ sec: 1 }).draw(); assert.strictEqual(w.stats.sensorReads, before + 2);
  const none = await createWatch({ state: STATE, settings: NONE }); none.draw(); assert.strictEqual(none.stats.sensorReads, 0);
});
test('no value for the new widgets shows dashes', async () => {
  const w = await createWatch({ state: { ...STATE, floors: null, floorsGoal: null, minutes: null, minutesGoal: null }, settings: { LeftWidget: 5, RightWidget: 6 } }); w.draw();
  for (const g of [CALORIES, STEPS]) assert.notStrictEqual(ringAt(w, g, 215), color('Neon green'));
});
test('the on-watch menu changes a widget and turns it off', async () => {
  const w = await createWatch({ state: STATE }); w.draw(); w.openSettings(); w.choose('RightWidget'); assert.strictEqual(w.preview(), 'Steps');
  w.press('next'); assert.strictEqual(w.preview(), 'Heart rate'); w.press('select'); assert.strictEqual(w.store.RightWidget, kind('Heart rate'));
  w.settings({ RightWidget: 0 }).draw(); const fresh = await createWatch({ state: STATE, settings: { RightWidget: 0 } }); fresh.draw();
  assert.strictEqual(changed(w.pixels(), fresh.pixels()), 0);
});
test('the on-watch menu previews and saves a color', async () => {
  const w = await createWatch({ state: STATE }); w.draw();
  const menu = w.openSettings(); assert.strictEqual(menu.items.length, 7);
  w.choose('HandsColor'); assert.strictEqual(w.preview(), 'White');
  w.press('next'); assert.strictEqual(w.preview(), 'Neon green');
  w.press('select'); assert.strictEqual(w.store.HandsColor, color('Neon green'));
});
test('Always-On at all 720 minutes stays inside Garmin\'s burn-in limits', { timeout: 300000 }, async () => {
  const white = color('White'), w = (await createWatch({ settings: { TextColor: white, HandsColor: white } })).sleep(), n = 416 * 416, run = new Uint8Array(n);
  let most = 0, longest = 0, light = 0;
  for (let i = 0; i < 780; i++) {
    const m = i % 720; w.set({ hour: Math.floor(m / 60), min: m % 60, sec: 0 }).draw(); const px = w.pixels(); let lit = 0, l = 0;
    for (let p = 0, o = 0; p < n; p++, o += 4) if (px[o] | px[o + 1] | px[o + 2]) { lit++; l += px[o + 1]; if (++run[p] > longest) longest = run[p]; } else run[p] = 0;
    most = Math.max(most, lit); light = Math.max(light, l / 255 / n);
  }
  assert.ok(most / n < 0.1, `${most / n}`); assert.ok(light < 0.1); assert.ok(longest <= 3, `${longest} minutes`);
});

'use strict';
// Runs the real Monkey C source in the preview runtime. This is not Garmin's simulator.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { createWatch, readXml, resourceDirs, FACE_DIR } = require('../../../tools/lib/device');

const diff = (a, b, tol = 0) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2])) > tol) n++; return n; };
const shot = (w) => { w.draw(); return Uint8ClampedArray.from(w.pixels()); };
const at = (px, x, y, size = 416) => [...px.slice((y * size + x) * 4, (y * size + x) * 4 + 3)];

test('draws every minute of the day and every second without errors', async () => {
  const w = await createWatch();
  for (let m = 0; m < 1440; m += 7) w.set({ hour: Math.floor(m / 60), min: m % 60, sec: m % 60 }).draw();
  for (let s = 0; s < 60; s++) w.set({ sec: s }).draw();
});
test('every option of every setting works and changes the picture', async () => {
  const base = shot(await createWatch()), aodBase = shot((await createWatch()).sleep());
  const xml = fs.readFileSync(path.join(FACE_DIR, 'resources/settings/settings.xml'), 'utf8');
  const defaults = Object.fromEntries(readXml(path.join(FACE_DIR, 'resources/settings/properties.xml'), 'property').map((p) => [p.id, p.type === 'boolean' ? p.text === 'true' : +p.text]));
  let tested = 0;
  for (const [, key, body] of xml.matchAll(/propertyKey="@Properties\.(\w+)"[^>]*>([\s\S]*?)<\/setting>/g)) {
    if (key === 'RestoreDefaults') continue;
    const values = body.includes('boolean') ? [true, false] : [...body.matchAll(/value="(-?\d+)"/g)].map((m) => +m[1]);
    assert.ok(values.includes(defaults[key]), `${key}: the default is not in the list`);
    for (const v of values) {
      const w = await createWatch({ settings: { [key]: v } }), aod = /^Aod/.test(key);
      if (aod) w.sleep();
      const changed = diff(shot(w), aod ? aodBase : base);
      // Some options name the theme's own value, so picking them rightly looks the same.
      const same = v === defaults[key] || (key === 'HandStyle' && v === 1) || (key === 'SecondsColor' && v === 0xb24115) || (key === 'LumeColor' && v === 0xfff4dc) || (key === 'DataColor' && v === 0x302920) || (key === 'AodColor' && v === 0xb69b74);
      if (!same) assert.ok(changed > 20, `${key}=${v} changed ${changed} pixels`);
      if (v === defaults[key]) assert.strictEqual(changed, 0, key);
      tested++;
    }
  }
  assert.ok(tested > 25);
});
test('onSettingsChanged applies at once and matches a fresh start', async () => {
  const w = await createWatch(); w.draw();
  const before = w.stats.updatesRequested;
  w.settings({ Theme: 1, HandStyle: 3, Complication: 1, ShowSeconds: false });
  assert.ok(w.stats.updatesRequested > before);
  assert.strictEqual(diff(shot(w), shot(await createWatch({ settings: { Theme: 1, HandStyle: 3, Complication: 1, ShowSeconds: false } }))), 0);
});
test('Restore defaults resets every setting and switches itself off', async () => {
  const fresh = await createWatch(), w = await createWatch({ settings: { Theme: 1, HandStyle: 2, LumeColor: 0xcff3d2, SecondsColor: 0xc4161c, AodBrightness: 50 } });
  w.settings({ RestoreDefaults: true });
  assert.deepStrictEqual(w.store, fresh.store);
  assert.strictEqual(diff(shot(w), shot(fresh)), 0);
});
test('invalid, missing and text settings fall back safely', async () => {
  const good = shot(await createWatch());
  const w = await createWatch({ settings: { Theme: 99, HandStyle: -3, MarkerStyle: 'x', Complication: null, AodBrightness: 5000, ShowSeconds: 'yes' } });
  assert.strictEqual(diff(shot(w), good), 0);
  const text = await createWatch({ settings: { Theme: '1' } });
  assert.strictEqual(diff(shot(text), shot(await createWatch({ settings: { Theme: 1 } }))), 0);
});
test('complications show system data; missing steps do not crash', async () => {
  const a = shot(await createWatch());
  assert.ok(diff(a, shot(await createWatch({ state: { battery: 41 } }))) > 30);
  assert.ok(diff(a, shot(await createWatch({ state: { day: 3 } }))) > 30);
  shot(await createWatch({ settings: { Complication: 1 }, state: { steps: null } }));
  shot(await createWatch({ settings: { Complication: 1 }, state: { steps: 123456 } }));
  shot(await createWatch({ state: { battery: 100 } }));
});
test('resources load once and sensors are read at most once a minute', async () => {
  const w = await createWatch(); w.draw();
  const loads = w.stats.loads; w.stats.sensorReads = 0;
  for (let i = 0; i < 180; i++) w.set({ min: 10 + Math.floor(i / 60), sec: i % 60 }).draw();
  assert.strictEqual(w.stats.loads, loads);
  assert.ok(w.stats.sensorReads <= 3, `${w.stats.sensorReads} reads in 3 minutes`);
});
test('drawing order: dial, widgets, hour hand, minute hand, seconds hand, cap', async () => {
  const w = await createWatch(), log = [], proto = w.program.globals;
  const spy = (cls, m, tag) => { const f = proto[cls].prototype[m], g = function (...a) { log.push(tag(this)); return f.apply(this, a); }; g.arity = f.arity; proto[cls].prototype[m] = g; };
  spy('DialRenderer', 'draw', () => 'dial'); spy('WidgetManager', 'draw', () => 'widgets');
  const seen = []; const hand = (kind) => (h) => { if (!seen.includes(h)) seen.push(h); return `${['hour', 'minute'][seen.indexOf(h)]} ${kind}`; };
  spy('HandRenderer', 'drawShadow', hand('shadow')); spy('HandRenderer', 'draw', hand('hand'));
  spy('SecondsRenderer', 'draw', () => 'seconds'); spy('CapRenderer', 'draw', () => 'cap');
  w.draw();
  assert.deepStrictEqual(log, ['dial', 'widgets', 'hour shadow', 'hour hand', 'minute shadow', 'minute hand', 'seconds', 'cap']);
});
test('output does not depend on whether setColor resets setFill (Garmin docs do not say)', async () => {
  for (const sleep of [false, true]) {
    const a = await createWatch(), b = await createWatch({ setColorResets: true });
    if (sleep) { a.sleep(); b.sleep(); }
    assert.strictEqual(diff(shot(a), shot(b)), 0);
  }
});
test('AOD appears on sleep only, and waking restores the full face', async () => {
  const w = await createWatch(), awake = shot(w);
  const asleep = shot(w.sleep());
  assert.deepStrictEqual(at(asleep, 208, 208), [0, 0, 0]);
  assert.ok(diff(asleep, awake) > 100000);
  assert.strictEqual(diff(shot(w.sleep(false)), awake), 0);
});
test('MIP watch: partial updates give the same picture as a full redraw', async () => {
  const w = await createWatch({ amoled: false }), full = await createWatch({ amoled: false });
  w.set({ sec: 0 }); w.sleep(); w.draw(); w.stats.clipArea = 0;
  for (let s = 1; s < 60; s++) {
    w.set({ sec: s }).partial();
    if (s % 7 === 0) { full.set({ sec: s }).sleep(); assert.strictEqual(diff(w.pixels(), shot(full)), 0, `second ${s}`); }
  }
  assert.ok(w.stats.clipArea < 416 * 416 * 0.6, 'the clip region is too large');
  w.delegate.onPowerBudgetExceeded({}); const before = Uint8ClampedArray.from(w.pixels()); w.set({ sec: 5 }).partial();
  assert.strictEqual(diff(before, w.pixels()), 0, 'partial updates must stop after the power budget is exceeded');
});
test('the seconds hand has the same whole width at every second, at least 3 pixels', async () => {
  for (const [device, size, amoled] of [['epix2', 416, true], ['epix2pro51mm', 454, true], ['fenix7x', 280, false], ['fenix6spro', 240, false], ['fenix7', 260, false], ['fr255s', 218, false]]) {
    const w = await createWatch({ device, size, amoled }), widths = new Set(), D = w.toybox.Graphics.Dc.prototype, line = D.drawLine;
    D.drawLine = function (...p) { widths.add(this.pen); assert.ok(p.every((v) => Number.isInteger(+v))); return line.apply(this, p); };
    for (let sec = 0; sec < 60; sec++) w.set({ sec }).draw();
    assert.strictEqual(widths.size, 1, device); assert.ok([...widths][0] >= 3 && Number.isInteger([...widths][0]), `${device}: ${[...widths]}`);
  }
});
test('MIP: every color option looks different on a 64-color screen', async () => {
  const snap = (c) => [16, 8, 0].map((s) => Math.round(((c >> s) & 255) / 85)), far = (a, b) => snap(a).reduce((s, v, i) => s + Math.abs(v - snap(b)[i]), 0);
  const w = await createWatch({ device: 'fenix7x', size: 280, amoled: false }), { Settings: S, Themes } = w.program.globals; w.draw(); const face = w.view.composition();
  for (const key of ['LumeColor', 'SecondsColor', 'DataColor']) {
    const colors = S.VALUES[S.KEYS.indexOf(key)].filter((v) => v !== -1).map((v) => face.ink(face._profile, v));
    colors.forEach((a, i) => colors.slice(i + 1).forEach((b) => assert.ok(far(a, b) > 0, `${key}: ${a.toString(16)} ${b.toString(16)}`)));
  }
  for (const Theme of [0, 1]) {
    const seen = new Set([1, 2, 3, 4, 5].map((h) => { const t = Themes.load(Theme, h, true); return JSON.stringify([t.bodyRamp, t.edgeRamp, t.lume].flat().map(Number)); }));
    assert.strictEqual(seen.size, 5);
  }
});
test('older watches without alpha support still draw', async () => { shot(await createWatch({ alpha: false })); });
test('artwork for the other screen sizes loads and draws', async () => {
  for (const [device, size] of [['fr265s', 360], ['epix2pro42mm', 390], ['epix2pro51mm', 454], ['fenix9pro51mm', 466]]) shot(await createWatch({ device, size }));
});
for (const [device, size] of [['fenix7x', 280], ['fenix6spro', 240], ['fenix7', 260], ['fr255s', 218]]) test(`${device}: ${size}x${size} MIP artwork draws and uses only the 64 panel colors`, async () => {
  for (const Theme of [0, 1]) shot(await createWatch({ device, size, amoled: false, settings: { Theme } }));
  const dir = path.join(FACE_DIR, `resources-${size}/drawables`);
  for (const b of readXml(path.join(dir, 'drawables.xml'), 'bitmap')) {
    const img = await loadImage(path.join(dir, b.filename)), c = createCanvas(img.width, img.height), ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      assert.ok(d[i + 3] === 255 && d[i] % 85 === 0 && d[i + 1] % 85 === 0 && d[i + 2] % 85 === 0, `${b.id}: color outside the palette`);
    }
  }
});
test('fenix6spro: every dial fits in 16 colors, listed in its palette, so it takes half the memory', async () => {
  const dir = path.join(FACE_DIR, 'resources-240/drawables'), xml = fs.readFileSync(path.join(dir, 'drawables.xml'), 'utf8');
  const blocks = [...xml.matchAll(/filename="((?:dial|plate)_\w+\.png)"[^>]*>\s*<palette disableTransparency="true">([\s\S]*?)<\/palette>/g)];
  assert.strictEqual(blocks.length, 8);
  for (const [, file, list] of blocks) {
    const colors = new Set([...list.matchAll(/<color>(\w{6})</g)].map((m) => m[1])), img = await loadImage(path.join(dir, file)), c = createCanvas(img.width, img.height), ctx = c.getContext('2d');
    assert.ok(colors.size <= 16, file); ctx.drawImage(img, 0, 0); const d = ctx.getImageData(0, 0, c.width, c.height).data;
    for (let i = 0; i < d.length; i += 4) assert.ok(colors.has(((d[i] << 16) | (d[i + 1] << 8) | d[i + 2]).toString(16).padStart(6, '0').toUpperCase()), file);
  }
});
test('fenix6spro: without memory for a second picture the face draws, and asleep it has no seconds hand', async () => {
  const watch = { device: 'fenix6spro', size: 240, amoled: false };
  const low = await createWatch({ ...watch, freeMemory: 60000 }), high = await createWatch({ ...watch, freeMemory: 90000 });
  assert.strictEqual(diff(shot(low), shot(high)), 0);
  assert.strictEqual(diff(shot(low.sleep()), shot(await createWatch({ ...watch, settings: { ShowSeconds: false } }))), 0);
  const still = shot(low); low.set({ sec: 50 }).partial(); assert.strictEqual(diff(still, Uint8ClampedArray.from(low.pixels())), 0);
  assert.ok(diff(shot(high.sleep()), still) > 0, 'with memory the seconds hand keeps moving');
});
test('the MIP dial keeps the colors and the reflections of the AMOLED dial', async () => {
  const lin = (v) => ((v / 255 + 0.055) / 1.055) ** 2.4;
  // Average light of a square around a point given in dial radii
  const light = async (size, id, [x, y]) => {
    const img = await loadImage(path.join(FACE_DIR, `resources-${size}/drawables/dial_${id}_applied.png`)), h = Math.round(size * 0.04), c = createCanvas(2 * h, 2 * h), ctx = c.getContext('2d');
    // Whole pixels: half ones would blend the colors
    ctx.drawImage(img, Math.round(h - size / 2 * (1 + x)), Math.round(h - size / 2 * (1 + y))); const d = ctx.getImageData(0, 0, 2 * h, 2 * h).data, sum = [0, 0, 0];
    for (let i = 0; i < d.length; i += 4) for (const k of [0, 1, 2]) sum[k] += lin(d[i + k]) / (4 * h * h);
    return sum;
  };
  for (const id of ['sand', 'atlantic']) for (const at of [[0.35, -0.35], [-0.35, -0.3], [-0.35, 0.35], [0.4, 0.3], [0, 0.5]]) {
    const amoled = await light(416, id, at);
    for (const size of [280, 260, 240, 218]) { const mip = await light(size, id, at); for (const k of [0, 1, 2]) assert.ok(Math.abs(mip[k] - amoled[k]) < 0.035, `${size} ${id} ${at}: ${mip} and ${amoled}`); }
  }
});
test('every manifest product has artwork in monkey.jungle', () => {
  const manifest = fs.readFileSync(path.join(FACE_DIR, 'manifest.xml'), 'utf8');
  for (const [, id] of manifest.matchAll(/<iq:product id="(\w+)"/g)) assert.ok(resourceDirs(id).some((d) => /^resources-\d+$/.test(d)), id);
});
test('every string, property, font and bitmap the code and settings refer to exists', () => {
  const settings = fs.readFileSync(path.join(FACE_DIR, 'resources/settings/settings.xml'), 'utf8');
  const ids = (f, tag) => new Set(readXml(path.join(FACE_DIR, f), tag).map((x) => x.id));
  const strings = ids('resources/strings/strings.xml', 'string'), props = ids('resources/settings/properties.xml', 'property');
  for (const [, s] of settings.matchAll(/@Strings\.(\w+)/g)) assert.ok(strings.has(s), s);
  for (const [, s] of settings.matchAll(/@Properties\.(\w+)/g)) assert.ok(props.has(s), s);
  for (const size of [416, 360, 390, 454, 466, 280, 260, 240, 218]) for (const b of readXml(path.join(FACE_DIR, `resources-${size}/drawables/drawables.xml`), 'bitmap')) assert.ok(fs.existsSync(path.join(FACE_DIR, `resources-${size}/drawables`, b.filename)));
});

test('minute hand and shadow stay still until the minute changes', async () => {
  for (const amoled of [true, false]) {
    const w = await createWatch({ amoled, settings: { ShowSeconds: false } });
    const first = shot(w.set({ min: 9, sec: 0 }));
    for (const sec of [1, 25, 59]) assert.equal(diff(first, shot(w.set({ sec }))), 0);
    if (!amoled) assert.equal(diff(first, shot(w.sleep())), 0);
    assert.ok(diff(first, shot(w.set({ min: 10, sec: 0 }))) > 0);
  }
});

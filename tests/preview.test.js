'use strict';
// The option previews: a fixed face, layers that change alone, and animations that stay in the settings.
const test = require('node:test');
const assert = require('node:assert');
const { createWatch } = require('../tools/lib/device');

const copy = (w) => Buffer.from(w.pixels());
const WATCHES = [['epix2', 416, true], ['fenix7x', 280, false], ['fenix6spro', 240, false]];
const LAYERS = ['_dial', '_cap', '_status', '_complications', '_hour', '_minute', '_seconds', '_aod'];
const open = async (key, options = {}) => { const w = await createWatch(options); w.openSettings(); w.choose(key); w.preview(); return w; };
/** Pixels that differ outside the arc on the left and the option name at the bottom. */
const changed = (a, b, size) => {
  const out = [], r = size / 2;
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) - r, y = Math.floor(i / size) - r;
    if ((y > r * 0.5 && y < r * 0.82 && Math.abs(x) < r * 0.9) || (x < -r * 0.55 && Math.hypot(x, y) > r * 0.9)) continue;
    if ([0, 1, 2].some((c) => a[i * 4 + c] !== b[i * 4 + c])) out.push(i);
  }
  return out;
};

test('while an option changes, every pixel of the face is the old one or the new one, in place', async () => {
  for (const [device, size, amoled] of WATCHES) for (const key of ['HandStyle', 'SecondsColor', 'MarkerStyle']) {
    const w = await open(key, { device, size, amoled, settings: { [key]: key === 'SecondsColor' ? 11682069 : 1 } }), before = copy(w);
    w.press('next'); const during = [0, 0.05, 0.1, 0.2].map((t) => { w.animateTo(t); w.frame(); return copy(w); });
    w.preview(); const after = copy(w), part = new Set(changed(before, after, size));
    assert.ok(part.size > 20, `${device} ${key}`);
    let shown = -1;
    for (const frame of during) {
      const fromOld = changed(before, frame, size), fromNew = new Set(changed(frame, after, size));
      assert.ok(fromOld.every((i) => part.has(i)), `${device} ${key}: something else moved`);
      assert.ok(fromOld.every((i) => !fromNew.has(i)), `${device} ${key}: a pixel from neither picture`);
      assert.ok(fromOld.length >= shown, `${device} ${key}: went backwards`); shown = fromOld.length;
    }
    assert.strictEqual(changed(before, during[0], size).length, 0, 'starts from the old option');
  }
});
test('no order of presses starts an animation that goes nowhere, which crashes the app', async () => {
  for (const [device, size, amoled] of WATCHES) {
    const w = await createWatch({ device, size, amoled }), S = w.program.globals.Settings; w.openSettings();
    for (const key of S.KEYS.filter((k, i) => S.VALUES[i].length > 1 && (amoled || !k.startsWith('Aod')))) {
      w.choose(key); w.preview();
      for (const k of ['next', 'previous', 'previous', 'next', 'next', 'next']) w.press(k); // without an update between
      for (const k of ['next', 'previous', 'next']) { w.press(k).animateTo(0.1); w.frame(); }
      w.preview(); assert.strictEqual(w.stats.animations.length, 0, key); w.press('back');
    }
  }
});
test('a theme changes at once, while the arc and the name still move', async () => {
  for (const [device, size, amoled] of WATCHES) {
    const w = await open('Theme', { device, size, amoled }), before = copy(w); w.press('next');
    const during = [0, 0.05, 0.1].map((t) => { w.animateTo(t); w.frame(); return copy(w); }); w.animateTo(9); w.frame();
    assert.strictEqual(w.stats.animations.length, 0); const after = copy(w);
    assert.ok(changed(before, after, size).length > size * size / 4, device);
    for (const frame of during) assert.strictEqual(changed(frame, after, size).length, 0, device);
    assert.ok(!during[0].equals(after), 'the overlay is still moving');
  }
});
test('the arc and the name move on their own, then everything stops', async () => {
  const w = await open('HandStyle'); w.press('next');
  assert.deepStrictEqual(w.stats.animations.map((a) => a.property).sort(), ['mark', 'name', 'reveal']);
  assert.strictEqual(new Set(w.stats.animations.map((a) => a.object)).size, 2, 'the overlay is not part of the face');
  const marks = []; w.dc.drawArc = (x, y, r, d, from) => marks.push(+from);
  for (const t of [0, 0.05, 0.1, 9]) { w.animateTo(t); marks.length = 0; w.frame(); w.marks = [...(w.marks || []), marks[2]]; }
  assert.deepStrictEqual(w.marks, [...w.marks].sort((a, b) => a - b)); assert.ok(w.marks[0] < w.marks[1] && w.marks[1] < w.marks[3]);
  assert.strictEqual(w.stats.animations.length, 0);
});
test('the arc is white with a black mark on the screen', async () => {
  for (const [device, size, amoled] of WATCHES) {
    const w = await open('HandStyle', { device, size, amoled }), r = Math.trunc(size / 2), d = w.pixels();
    const at = (deg) => { const i = Math.round(r - Math.sin(deg * Math.PI / 180) * r * 0.95) * size + Math.round(r + Math.cos(deg * Math.PI / 180) * r * 0.95); return d[i * 4 + 1]; };
    assert.ok(at(180) > 250 && at(205) > 250, `${device}: the track is ${at(180)}`); assert.ok(at(136) < 5, `${device}: the mark is ${at(136)}`);
  }
});
test('the mark is as long as one option\'s share of the track', async () => {
  const lengths = {};
  for (const key of ['Theme', 'MarkerStyle', 'HandStyle', 'LumeColor', 'SecondsColor']) {
    const w = await open(key), S = w.program.globals.Settings, arcs = [], marks = [], count = S.VALUES[S.KEYS.indexOf(key)].length;
    w.dc.drawArc = (x, y, r, d, from, to) => arcs.push([+from, +to]);
    for (let i = 0; i < count; i++) { arcs.length = 0; w.preview(); marks.push(arcs[2]); w.press('next'); }
    const [top, end] = arcs[1], length = marks[0][1] - marks[0][0]; lengths[count] = length;
    assert.ok(Math.abs(length - 76 / count) <= 0.5, `${key}: ${length} for ${count}`);
    assert.ok(marks.every(([a, b]) => b - a === length && a >= top + 2 && b <= end - 2), key);
    assert.strictEqual(marks[0][0], top + 2, 'first at the top'); assert.strictEqual(marks[count - 1][1], end - 2, 'last at the bottom');
  }
  assert.ok(lengths[2] > lengths[3] && lengths[3] > lengths[5] && lengths[5] > lengths[6]);
});
test('the arc leaves 3 seconds after the last press and comes back with the next one', async () => {
  for (const [device, size, amoled] of WATCHES) {
    const w = await open('HandStyle', { device, size, amoled }), arcs = () => { let n = 0; const d = w.dc.drawArc; w.dc.drawArc = function (...a) { n++; return d.apply(this, a); }; w.frame(); w.dc.drawArc = d; return n; };
    const r = Math.trunc(size / 2), edge = () => { const d = w.pixels(); return d[(r * size + Math.round(r * 0.05)) * 4 + 2]; };
    assert.strictEqual(arcs(), 3, 'there when the preview opens'); w.wait(2999); assert.strictEqual(arcs(), 3); const shown = edge();
    w.wait(1).animateTo(0.1); assert.strictEqual(arcs(), 3, 'moving out'); const name = w.preview();
    assert.strictEqual(arcs(), 0); assert.ok(name, 'the name stays'); assert.ok(shown > 250 && edge() < 250, `${device}: ${shown} ${edge()}`);
    w.press('next').preview(); assert.strictEqual(arcs(), 3, 'back with a press'); 
    w.wait(2000); w.press('previous').preview(); w.wait(2000); assert.strictEqual(arcs(), 3, 'a press starts the 3 seconds again');
    w.wait(1000).animateTo(0.1); w.press('next').preview(); assert.strictEqual(arcs(), 3, 'a press while it is leaving'); assert.strictEqual(w.stats.timers.length, 1);
    w.press('back'); assert.strictEqual(w.stats.timers.length, 0, 'nothing runs after the preview');
  }
  const single = await open('RestoreDefaults'); assert.strictEqual(single.stats.timers.length, 0);
  const w = await open('HandStyle'); w.sleep(); w.wait(3000); assert.strictEqual(w.stats.animations.length, 0); w.press('next'); assert.strictEqual(w.stats.timers.length, 0); w.frame();
});
test('the face is drawn once per option, however many updates the animation takes', async () => {
  const w = await open('HandStyle'), proto = w.program.globals.DialRenderer.prototype, draw = proto.draw; let count = 0;
  proto.draw = Object.assign(function (...a) { count++; return draw.apply(this, a); }, { arity: draw.arity });
  w.press('next'); for (let i = 0; i < 12; i++) { w.animateTo(i / 40); w.frame(); } w.preview();
  assert.strictEqual(count, 1);
});
test('a setting rebuilds only its own layers', async () => {
  const own = {
    MarkerStyle: ['_dial'], HandStyle: ['_hour', '_minute', '_aod'], LumeColor: ['_dial', '_hour', '_minute'], ShowSeconds: ['_seconds'], SecondsColor: ['_seconds'],
    UpperDisplay: ['_status'], Complication: ['_complications'], DataColor: ['_status', '_complications'], AodColor: ['_aod'], AodBrightness: ['_aod'],
  };
  for (const [key, layers] of Object.entries(own)) {
    const w = await open(key, { settings: key === 'DataColor' ? { UpperDisplay: 1 } : {} }), engine = w.view.engine(), before = LAYERS.map((l) => engine[l]);
    w.press('next').preview();
    assert.deepStrictEqual(LAYERS.filter((l, i) => engine[l] !== before[i]).sort(), [...layers].sort(), key);
  }
});
test('layers that were kept give the same picture as a face built from scratch', async () => {
  for (const [device, size, amoled] of WATCHES) {
    const w = await createWatch({ device, size, amoled }), S = w.program.globals.Settings; w.draw();
    let seed = 7; const random = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n;
    for (let step = 0; step < 14; step++) {
      const s = step < S.COUNT - 1 ? step : random(S.COUNT - 1);
      w.settings({ [S.KEYS[s]]: S.VALUES[s][1 + random(S.VALUES[s].length - 1)] });
      for (const asleep of amoled ? [false, true] : [false]) {
        const fresh = await createWatch({ device, size, amoled, settings: { ...w.store } });
        w.sleep(asleep).draw(); fresh.sleep(asleep).draw();
        assert.ok(copy(w).equals(copy(fresh)), `${device} step ${step} ${S.KEYS[s]} asleep ${asleep}`);
      }
      w.sleep(false);
    }
  }
});
test('another theme keeps the choices the user made', async () => {
  const chosen = { MarkerStyle: 2, HandStyle: 4, LumeColor: 13628370, SecondsColor: 3108510, Complication: 1, DataColor: 16774364 };
  const w = await open('Theme', { settings: chosen }); w.press('next').preview(); w.press('select');
  assert.strictEqual(w.store.Theme, 1); for (const [k, v] of Object.entries(chosen)) assert.strictEqual(w.store[k], v, k);
  const direct = await createWatch({ settings: { ...chosen, Theme: 1 } }); direct.draw(); w.draw();
  assert.ok(copy(w).equals(copy(direct)));
});
test('BACK and START in the middle of an animation stop it and leave a clean face', async () => {
  for (const key of ['back', 'select']) {
    const w = await open('HandStyle'), saved = { ...w.store }; w.press('next').animateTo(0.1); w.frame(); w.press(key);
    assert.strictEqual(w.stats.animations.length, 0); w.draw();
    const fresh = await createWatch({ settings: { ...w.store } }); fresh.draw(); assert.ok(copy(w).equals(copy(fresh)), key);
    assert.strictEqual(w.store.HandStyle, key === 'back' ? saved.HandStyle : 1);
  }
});
test('quick presses end on the right option', async () => {
  const w = await open('HandStyle'); for (let i = 0; i < 4; i++) { w.press('next').animateTo(0.04); if (i % 2) w.frame(); }
  const name = w.preview(), fast = copy(w), slow = await open('HandStyle'); let last; for (let i = 0; i < 4; i++) last = slow.press('next').preview();
  assert.strictEqual(name, last); assert.ok(fast.equals(copy(slow)));
});
test('without memory for pictures, or in low-power mode, options switch at once', async () => {
  for (const [device, size, amoled] of WATCHES) {
    const small = await open('HandStyle', { device, size, amoled, noBuffers: true }), full = await open('HandStyle', { device, size, amoled });
    small.press('next'); assert.strictEqual(small.stats.animations.length, 0); small.frame(); full.press('next').preview();
    assert.ok(copy(small).equals(copy(full)), device);
  }
  const w = await open('HandStyle'); w.sleep(); w.press('next'); assert.strictEqual(w.stats.animations.length, 0); w.frame();
});
test('a preview keeps one time, and the face itself never starts an animation', async () => {
  const w = await open('MarkerStyle'), before = copy(w); w.press('next').preview(); w.set({ hour: 4, min: 31, sec: 2 });
  w.press('previous').preview(); assert.ok(copy(w).equals(before)); w.press('back');
  w.draw(); w.sleep().draw(); w.sleep(false).draw(); assert.strictEqual(w.stats.animations.length + w.stats.timers.length, 0);
});

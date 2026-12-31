'use strict';
// On-watch settings: menu, previews and Garmin's watch face editor.
// Runs the real Monkey C source against a stand-in for Garmin's API, not in Garmin's simulator.
const test = require('node:test');
const assert = require('node:assert');
const { createWatch } = require('../../../tools/lib/device');

const same = (a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)) === 0;
const pixels = (w) => Uint8ClampedArray.from(w.pixels());
const face = (w) => { w.draw(); return pixels(w); };
const keys = (w, menu) => menu.items.map((i) => w.program.globals.Settings.KEYS[i.id]);
const editorConfig = (w) => ({
  styleId: 7, accentColor: { color: 0xc4161c }, complicationColor: { color: 0xfff4dc },
  complicationSettings: [{ uniqueIdentifier: 1, complicationId: w }],
});
const steps = { getType: () => 2 }, battery = { getType: () => 1 };

test('the menu lists every setting with its current value', async () => {
  const w = await createWatch({ settings: { HandStyle: 3, ShowSeconds: false } }), menu = w.openSettings();
  assert.deepStrictEqual(keys(w, menu), w.program.globals.Settings.KEYS);
  const sub = (key) => menu.items[keys(w, menu).indexOf(key)].sub;
  assert.strictEqual(sub('ShowSeconds').text, 'Hidden');
  assert.strictEqual(sub('HandStyle').text, 'Champagne dauphine');
  assert.strictEqual(sub('RestoreDefaults'), null);
  const mip = await createWatch({ amoled: false });
  assert.ok(!keys(mip, mip.openSettings()).some((k) => /^Aod/.test(k)), 'MIP watches have no Always-On Display');
});

/** Pixels that differ, without the position arc drawn over a preview. */
const changed = (a, b, size = 416) => {
  const out = [], r = size / 2;
  for (let i = 0; i < size * size; i++) {
    const x = (i % size) - r, y = Math.floor(i / size) - r;
    if (x < -r * 0.55 && Math.hypot(x, y) > r * 0.9) continue;
    if ([0, 1, 2].some((c) => a[i * 4 + c] !== b[i * 4 + c])) out.push([x / r, y / r]);
  }
  return out;
};

test('previews open on the current value, move both ways and wrap, on one screen', async () => {
  const w = await createWatch({ settings: { MarkerStyle: 1 } }); w.openSettings(); w.choose('MarkerStyle');
  const screen = w.views[1].view, first = w.preview(), seen = [first], asked = w.stats.updatesRequested;
  for (let i = 0; i < 2; i++) seen.push(w.press('next').preview());
  assert.strictEqual(new Set(seen).size, 3);
  assert.strictEqual(w.press('next').preview(), first);
  assert.strictEqual(w.press('previous').preview(), seen[2]);
  assert.ok(w.stats.updatesRequested >= asked + 4, 'each move asks for a redraw');
  assert.strictEqual(w.views.length, 2); assert.strictEqual(w.views[1].view, screen, 'a new screen would slide the whole face');
});
test('only the part being set changes between options', async () => {
  const parts = {
    // The dial, numerals and date window stand still while the hands or their colors change
    HandStyle: ([x, y]) => Math.hypot(x, y) < 0.93 && !(x > 0.55 && Math.abs(y) < 0.12) && !(Math.abs(x) < 0.15 && y < -0.55),
    SecondsColor: ([x, y]) => Math.abs(x * Math.cos(33 * Math.PI / 30) + y * Math.sin(33 * Math.PI / 30)) < 0.07,
    Complication: ([x, y]) => Math.abs(x) < 0.31 && y > 0.2 && y < 0.42,
    UpperDisplay: ([x, y]) => Math.abs(x) < 0.4 && y > -0.55 && y < -0.28,
  };
  for (const [device, size, amoled] of [['epix2', 416, true], ['fenix7x', 280, false]]) for (const [key, inside] of Object.entries(parts)) {
    const w = await createWatch({ device, size, amoled }); w.openSettings(); w.choose(key); w.preview();
    let last = pixels(w), total = 0;
    const options = w.program.globals.Settings.VALUES[w.program.globals.Settings.KEYS.indexOf(key)].length;
    for (let i = 1; i < options; i++) {
      w.press('next').preview(); const now = pixels(w), moved = changed(last, now, size); last = now; total += moved.length;
      assert.deepStrictEqual(moved.filter((p) => !inside(p)).slice(0, 3), [], `${device} ${key} ${i}`);
    }
    assert.ok(total > 20, `${device} ${key}`);
  }
});
test('the arc shows the position among the options', async () => {
  const w = await createWatch(), arcs = []; w.openSettings(); w.dc.drawArc = (x, y, r, direction, from, to) => arcs.push([+from, +to]);
  w.choose('HandStyle'); let last = -1;
  for (let i = 0; i < 6; i++) { arcs.length = 0; w.preview(); const [, track, thumb] = arcs; assert.ok(thumb[0] > last && thumb[0] >= track[0] && thumb[1] <= track[1]); last = thumb[0]; w.press('next'); }
  w.press('back'); w.choose('RestoreDefaults'); arcs.length = 0; w.preview(); assert.strictEqual(arcs.length, 0, 'nothing to page through');
});
test('previews write nothing over the face', async () => {
  for (const [device, size, amoled] of [['epix2', 416, true], ['fenix7x', 280, false]]) {
    const w = await createWatch({ device, size, amoled }), menu = w.openSettings(), S = w.program.globals.Settings;
    for (const row of menu.items) { w.choose(S.KEYS[row.id]); w.preview(); assert.deepStrictEqual(w.stats.texts, [], S.KEYS[row.id]); w.press('next').preview(); assert.deepStrictEqual(w.stats.texts, []); w.press('back'); }
  }
});
test('BACK stores nothing and the face is unchanged', async () => {
  const w = await createWatch(), before = face(w), store = { ...w.store };
  w.openSettings(); w.choose('Theme'); w.preview(); w.press('next').preview(); w.press('back');
  assert.strictEqual(w.views.length, 1);
  assert.deepStrictEqual(w.store, store);
  assert.ok(same(face(w), before));
});
test('every option can be saved, shows in the menu and survives a restart', async () => {
  const w = await createWatch(), S = w.program.globals.Settings;
  for (let s = 0; s < S.COUNT - 1; s++) for (let i = 0; i < S.VALUES[s].length; i++) {
    const key = S.KEYS[s], menu = w.openSettings(); w.choose(key);
    const label = w.press('next').preview(); w.press('select');
    assert.strictEqual(w.views.length, 1);
    assert.strictEqual(menu.items[s].sub.text, label, key);
    const again = await createWatch({ settings: { ...w.store } });
    assert.ok(same(face(again), face(w)), `${key}: ${label}`);
  }
});

test('a preview is the same picture as the saved face, apart from the arc', async () => {
  const w = await createWatch(); w.openSettings(); w.choose('HandStyle'); w.press('next').preview();
  const shown = pixels(w); w.press('select');
  assert.strictEqual(changed(shown, face(w)).length, 0);
});
test('always-on settings preview the Always-On Display, then the face is awake again', async () => {
  const w = await createWatch(), before = face(w); w.openSettings(); w.choose('AodColor'); w.preview();
  assert.deepStrictEqual([...pixels(w).slice((208 * 416 + 208) * 4, (208 * 416 + 208) * 4 + 3)], [0, 0, 0]);
  w.press('back'); assert.ok(same(face(w), before));
});
test('settings open before the face was ever drawn', async () => {
  const w = await createWatch({ settingsOnly: true }); w.openSettings(); w.choose('Theme');
  assert.ok(w.preview()); w.press('next').preview(); w.press('select'); assert.strictEqual(w.store.Theme, 1);
});
test('restoring defaults on the watch needs a confirmation', async () => {
  const w = await createWatch({ settings: { Theme: 1, HandStyle: 4 } }), fresh = await createWatch();
  w.openSettings(); w.choose('RestoreDefaults'); w.preview(); w.press('back'); assert.strictEqual(w.store.Theme, 1);
  w.choose('RestoreDefaults'); w.preview(); w.press('select'); assert.deepStrictEqual(w.store, fresh.store);
});
test('a change on the phone updates the open menu', async () => {
  const w = await createWatch(), menu = w.openSettings();
  w.settings({ Theme: 1 }); assert.match(menu.items[0].sub.text, /Atlantic/);
});

test('editor: its configuration wins over the stored settings', async () => {
  const w = await createWatch({ editor: editorConfig(steps), settings: { Theme: 0 } });
  const plain = await createWatch({ settings: { Theme: 1, HandStyle: 3, SecondsColor: 0xc4161c, DataColor: 0xfff4dc, Complication: 1 } });
  assert.ok(same(face(w), face(plain)));
  assert.deepStrictEqual(keys(w, w.openSettings()), ['MarkerStyle', 'LumeColor', 'ShowSeconds', 'UpperDisplay', 'AodColor', 'AodBrightness', 'RestoreDefaults']);
});
test('editor: null configuration and null fields fall back to the stored settings', async () => {
  const plain = face(await createWatch({ settings: { Theme: 1 } }));
  const none = await createWatch({ editor: null, settings: { Theme: 1 } });
  assert.ok(same(face(none), plain));
  assert.strictEqual(none.openSettings().items.length, 12, 'without a configuration the menu offers everything');
  for (const fields of [{ complicationSettings: null, accentColor: null, complicationColor: null }, { complicationSettings: [null], accentColor: { color: null }, complicationColor: { color: null } }]) {
    assert.ok(same(face(await createWatch({ editor: { styleId: null, ...fields }, settings: { Theme: 1 } })), plain));
  }
});
test('editor: an empty slot hides the lower display', async () => {
  const c = { styleId: 0, accentColor: null, complicationColor: null, complicationSettings: [{ uniqueIdentifier: 1, complicationId: null }] };
  assert.ok(same(face(await createWatch({ editor: c })), face(await createWatch({ settings: { Complication: 2 } }))));
});
test('editor: the default colors mean "theme default"', async () => {
  const c = { styleId: 5, accentColor: { color: 0xb24115 }, complicationColor: { color: 0x302920 }, complicationSettings: null };
  assert.ok(same(face(await createWatch({ editor: c })), face(await createWatch({ settings: { Theme: 1 } }))));
});
test('editor: a change on the phone is copied into the active configuration', async () => {
  const w = await createWatch({ editor: editorConfig(battery) }); w.draw();
  w.settings({ Theme: 1, SecondsColor: 0x2f6e9e, Complication: 2 });
  assert.deepStrictEqual([w.configs.active.styleId, w.configs.active.accentColor.color, w.configs.active.complicationColor.color, w.configs.active.complicationSettings[0].complicationId], [7, 0x2f6e9e, 0xfff4dc, null]);
  w.configs.refuse = true; w.settings({ Theme: 0 }); w.draw(); // a refused write must not stop the face
});
test('editor: edit mode reads the given configuration and follows live changes', async () => {
  const other = { name: 'other' }, w = await createWatch({ editor: editorConfig(battery), start: { launchedFromWatchFaceSettingsEditor: true, configId: other } });
  w.configs.other = { styleId: 2, accentColor: null, complicationColor: null, complicationSettings: [{ uniqueIdentifier: 1, complicationId: battery }] };
  assert.ok(same(face(w), face(await createWatch({ settings: { HandStyle: 3 } }))));
  w.configs.other.styleId = 0;
  w.delegate.onWatchFaceConfigEdited({ configId: other, type: 0, committed: false });
  assert.ok(same(face(w), face(await createWatch())));
});
test('editor: touch and hold opens nothing while editing', async () => {
  for (const [launched, expected] of [[true, undefined], [false, 12]]) {
    const w = await createWatch({ editor: editorConfig(battery), start: { launchedFromWatchFaceSettingsEditor: launched, configId: null } }); w.draw();
    assert.strictEqual(w.delegate.onPress({ getCoordinates: () => [350, 208] }), !launched); assert.strictEqual(w.stats.opened, expected);
  }
});
test('editor: a touch on the lower display selects its slot, elsewhere it does not', async () => {
  const w = await createWatch({ editor: editorConfig(battery), start: { launchedFromWatchFaceSettingsEditor: true, configId: null } }); w.draw();
  const [x, y, width, height] = w.view.composition().infoBounds(), tap = (a, b) => w.delegate.onTap({ getCoordinates: () => [a, b] });
  assert.strictEqual(tap(5, 208), false); assert.strictEqual(w.stats.selected, undefined);
  assert.strictEqual(tap(x + (width >> 1), y + (height >> 1)), true); assert.strictEqual(w.stats.selected, 1);
  const slot = w.delegate.getComplicationDrawable({ uniqueIdentifier: 1 });
  assert.deepStrictEqual([slot.locX, slot.locY, slot.width, slot.height], [x, y, width, height]); slot.draw(w.dc);
  assert.strictEqual(w.delegate.getComplicationDrawable({ uniqueIdentifier: 9 }), null);
});

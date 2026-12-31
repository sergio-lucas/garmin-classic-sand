'use strict';
// The status row in place of the logo, and the steps readout with its icon.
const test = require('node:test');
const assert = require('node:assert');
const { createWatch } = require('../../../tools/lib/device');
const { listThemes } = require('../../../tools/lib/theme');
const { createCanvas } = require('@napi-rs/canvas');

const shot = (w) => { w.draw(); return Uint8ClampedArray.from(w.pixels()); };
const changed = (a, b) => { const out = []; for (let i = 0; i < a.length; i += 4) if (a[i] !== b[i] || a[i + 1] !== b[i + 1] || a[i + 2] !== b[i + 2]) out.push(i / 4); return out; };
const face = (settings = {}, state = {}, watch = {}) => createWatch({ settings: { UpperDisplay: 1, ...settings }, state: { hour: 8, min: 20, sec: 40, ...state }, ...watch });
const SCREENS = [['epix2', 416, true], ['epix2pro42mm', 390, true], ['epix2pro51mm', 454, true], ['fenix7x', 280, false], ['fenix6spro', 240, false], ['fenix7', 260, false], ['fr255s', 218, false]];
/** Pixels of exactly this color inside the battery icon's part of the row. */
const count = (px, hex, size = 416) => { const c = [hex >> 16, (hex >> 8) & 255, hex & 255]; let n = 0; for (let y = Math.floor(size * 0.27); y < size * 0.33; y++) for (let x = 0; x < size; x++) { const i = (y * size + x) * 4; if (px[i] === c[0] && px[i + 1] === c[1] && px[i + 2] === c[2]) n++; } return n; };

test('the plate removes exactly the logo, on every screen, theme and marker style', async () => {
  for (const [device, size, amoled] of SCREENS) for (const [Theme, t] of listThemes().entries()) for (const MarkerStyle of [0, 1, 2]) {
    const bare = await face({ Theme, MarkerStyle }, {}, { device, size, amoled });
    const draw = bare.program.globals.StatusRenderer.prototype.draw; // keep the plate, drop the row on top of it
    bare.program.globals.StatusRenderer.prototype.draw = Object.assign(function (dc, bounds) { dc.drawBitmap(this._plateX, Math.trunc(bounds.cy + 0.5) - (this._plate.getHeight() >> 1), this._plate); }, { arity: draw.arity });
    const px = changed(shot(await face({ Theme, MarkerStyle, UpperDisplay: 0 }, {}, { device, size, amoled })), shot(bare)), r = size / 2;
    const xs = px.map((p) => p % size), ys = px.map((p) => Math.floor(p / size)), name = `${device} ${t.id} ${MarkerStyle}`;
    assert.ok(px.length > size * 0.4 && px.length < size * size * 0.012, `${name}: ${px.length} pixels`);
    assert.ok(Math.max(...xs.map((x) => Math.abs(x + 0.5 - r))) < 0.225 * r, `${name}: too wide`);
    assert.ok(Math.min(...ys) >= r - 0.515 * r && Math.max(...ys) <= r - 0.29 * r, `${name}: wrong height`);
  }
});
test('the battery fills with the charge', async () => {
  let last = -1;
  for (const battery of [1, 20, 40, 60, 80, 100]) {
    const w = await face({ Complication: 2 }, { battery }), parts = {}, text = w.dc.drawText; let rects = 0;
    w.dc.fillRectangle = (x, y) => { if (+y < 200) rects++; };
    w.dc.drawText = function (x, y, font, s, just) { if (/^(b|\|+)$/.test(s)) parts[s[0]] = { x: +x, y: +y, font, s }; return text.call(this, x, y, font, s, just); };
    w.draw();
    const width = parts['|'].s.length;
    assert.ok(width > last && width >= 1 && width <= 16, `${battery}%: ${width}`); last = width;
    // Outline and charge come from one font at one height, so no watch can shift them apart
    assert.strictEqual(rects, 0); assert.strictEqual(parts['|'].y, parts.b.y); assert.strictEqual(parts['|'].font, parts.b.font);
  }
  assert.strictEqual(last, 16);
});
test('battery icon and digits share one color, which follows the theme and the data color', async () => {
  for (const [settings, color] of [[{ Theme: 0 }, 0x302920], [{ Theme: 1 }, 0xf3faff], [{ Theme: 1, DataColor: 0xb24115 }, 0xb24115]]) {
    const w = await face(settings), used = new Set(), text = w.dc.drawText;
    w.dc.drawText = function (x, y, font, s, just) { if (/^b$|%/.test(s)) used.add(this.fg); return text.call(this, x, y, font, s, just); };
    assert.ok(count(shot(w), color) > 100);
    assert.deepStrictEqual([...used], [color]);
  }
  const w = await face({ Theme: 0 }); w.draw(); w.settings({ Theme: 1 });
  assert.ok(count(shot(w), 0xf3faff) > 100, 'changes with the theme at once');
});
test('do-not-disturb and alarm show only while active, and the row stays centered', async () => {
  for (const [device, size, amoled] of SCREENS) for (const battery of [5, 100]) for (const dnd of [false, true]) for (const alarms of [0, 2]) {
    const w = await face({ ShowSeconds: false }, { battery, dnd, alarms }, { device, size, amoled }), drawn = [], text = w.dc.drawText, r = size / 2;
    w.dc.drawText = function (x, y, font, s, just) { if (+y < r - 10 && !/[|i]/.test(s)) drawn.push([s, +x, +x + this.getTextWidthInPixels(s, font)]); return text.call(this, x, y, font, s, just); };
    w.draw();
    assert.strictEqual(drawn.map((d) => d[0]).join(' '), ['b', `${battery}%`, dnd && 'd', alarms && 'a'].filter(Boolean).join(' '));
    assert.ok(Math.abs((drawn[0][1] + drawn.at(-1)[2]) / 2 - r) <= 1, `${device}: off center`);
    assert.ok(drawn.at(-1)[2] < r * 1.5, `${device}: too wide`);
    for (let i = 1; i < drawn.length; i++) assert.ok(drawn[i][1] > drawn[i - 1][2], `${device}: parts overlap`);
  }
});
test('status changes appear when the face is shown again; steps are grouped and may be missing', async () => {
  const w = await face(), before = shot(w); w.set({ dnd: true }); w.view.onShow();
  assert.ok(changed(before, shot(w)).length > 50);
  for (const [steps, expected] of [[null, '--'], [0, '0'], [999, '999'], [8432, '8 432'], [12005, '12 005']]) {
    const s = await face({ Complication: 1 }, { steps }), seen = [], text = s.dc.drawText;
    s.dc.drawText = function (x, y, font, t, just) { seen.push(t); return text.call(this, x, y, font, t, just); };
    s.draw(); assert.ok(seen.join(' ').endsWith(`s ${expected}`), `${steps}: ${seen}`);
  }
});
test('icons and digits are level, at whole pixels, on every screen', async () => {
  // Middle of the visible rows of a glyph, from the top of its line
  const middle = (font, ch) => {
    const q = font.chars.get(ch), c = createCanvas(q.width, q.height), x = c.getContext('2d'), rows = [];
    x.drawImage(font.page, q.x, q.y, q.width, q.height, 0, 0, q.width, q.height);
    const d = x.getImageData(0, 0, q.width, q.height).data;
    for (let y = 0; y < q.height; y++) for (let i = 0; i < q.width; i++) { const p = (y * q.width + i) * 4; if (d[p] * d[p + 3] > 100 * 255) { rows.push(y); break; } }
    return (rows[0] + rows.at(-1) + 1) / 2;
  };
  for (const [device, size, amoled] of SCREENS) {
    const w = await face({ Complication: 1, ShowSeconds: false }, { steps: 8432, dnd: true }, { device, size, amoled }), at = {}, text = w.dc.drawText;
    w.dc.drawText = function (x, y, font, s, just) {
      if (/^[bdsi|]+$|%|432/.test(s)) { assert.ok(Number.isInteger(+x) && Number.isInteger(+y) && !(just & 4), `${device} "${s}": let the watch round nothing`); at[/\|/.test(s) ? '|' : s] = +y + middle(font, s[0]); }
      return text.call(this, x, y, font, s, just);
    };
    w.draw();
    for (const [icon, digits] of [['b', '|'], ['i', 'd'], ['b', '82%'], ['d', '82%'], ['s', '432']]) assert.ok(Math.abs(at[icon] - at[digits]) <= 0.5, `${device}: ${icon} at ${at[icon]}, ${digits} at ${at[digits]}`);
  }
});
test('the lower battery is the same as the upper one, with one line below it', async () => {
  for (const [device, size, amoled] of SCREENS) for (const Theme of [0, 1]) for (const battery of [7, 100]) {
    const w = await face({ Theme, Complication: 0, ShowSeconds: false }, { battery }, { device, size, amoled }), rows = { up: [], low: [] }, lines = [], text = w.dc.drawText, fill = w.dc.fillRectangle, r = size / 2;
    w.dc.drawText = function (x, y, font, s, just) { if (/^(b|\|+|\d+%)$/.test(s)) rows[+y < r ? 'up' : 'low'].push([s, +x, +y, this.fg]); return text.call(this, x, y, font, s, just); };
    w.dc.fillRectangle = function (x, y, a, b) { if (Math.abs(+x + a / 2 - r) < 2 && +y > r && b === 2) lines.push(+y); return fill.call(this, x, y, a, b); };
    w.draw();
    const relative = (row) => row.map(([s, x, y, color]) => [s, x - row[0][1], y - row[0][2], color]);
    assert.strictEqual(rows.low.length, 3); assert.deepStrictEqual(relative(rows.low), relative(rows.up));
    assert.strictEqual(lines.length, 1); assert.ok(lines[0] > rows.low[2][2]);
  }
});

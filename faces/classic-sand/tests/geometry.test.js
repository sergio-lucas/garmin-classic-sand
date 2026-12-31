'use strict';
const test = require('node:test');
const assert = require('node:assert');
const G = require('../../../tools/lib/geometry');
const { listThemes } = require('../../../tools/lib/theme');
const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);

for (const t of listThemes()) for (const which of ['hour', 'minute']) for (const [id, s] of Object.entries(t.handStyles)) {
  test(`${t.id} ${which} hand, ${id}: exact size, symmetrical, valid layers`, () => {
    const l = G.handLayers(t, which, s.silhouette), o = l.outline, xs = o.map((p) => p[0]), ys = o.map((p) => p[1]);
    near(Math.max(...ys), t.hands[which].lengthR); near(Math.max(...xs) - Math.min(...xs), t.hands[which].widthR);
    for (const [x, y] of o) assert.ok(o.some(([u, v]) => Math.abs(u + x) < 1e-9 && Math.abs(v - y) < 1e-9), 'outline is not symmetrical');
    for (const n of G.HAND_LAYER_NAMES) { assert.ok(l[n].length >= 3 && l[n].length <= 64, n); assert.ok(Math.abs(G.area(l[n])) > 1e-5, `${n} is empty`); }
    assert.ok(Math.max(...l.border.map((p) => p[1])) - t.hands[which].lengthR <= 0.004, 'border makes the hand too long');
  });
}
test('batons: 12 hours, a pair at 12, evenly spaced, clear of the date window', () => {
  for (const t of listThemes()) for (const style of Object.keys(t.markers.styles)) {
    const b = G.batons(t, style);
    assert.strictEqual(b.length, 13); assert.strictEqual(b.filter((x) => x.hour === 0).length, 2);
    b.forEach((x) => near(x.angle, (x.hour * Math.PI) / 6));
    assert.ok(b.find((x) => x.hour === 3).rect[0][1] > t.date.xR + t.date.widthR / 2);
  }
});

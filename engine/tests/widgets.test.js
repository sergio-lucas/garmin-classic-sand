'use strict';
// The widget contracts, without any watch face: only engine sources and a few classes written here.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { load, walk } = require('../../tools/lib/monkeyc');
const { ROOT } = require('../../tools/lib/paths');

const ENGINE = path.join(ROOT, 'engine/source');
/** Monkey C classes for the tests: a provider that counts, a renderer that logs, an action that can refuse. */
const FAKES = `
import Toybox.Graphics;
import Toybox.Lang;
class FakeProvider extends DataProvider {
    var reads as Number = 0;
    function initialize() { DataProvider.initialize(); }
    function getValue() as Object? { reads += 1; return reads; }
}
class FakeRenderer extends WidgetRenderer {
    var drawn as Array<Object?> = [] as Array<Object?>;
    function initialize() { WidgetRenderer.initialize(); }
    function draw(dc as Graphics.Dc, bounds as Bounds, value as Object?) as Void { drawn.add(value); }
}
class FakeAction extends WidgetAction {
    var works as Boolean;
    var runs as Number = 0;
    function initialize(w as Boolean) { WidgetAction.initialize(); works = w; }
    function execute() as Boolean { runs += 1; return works; }
}
`;
function engine(toybox = {}) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'engine-')), 'Fakes.mc'); fs.writeFileSync(file, FAKES);
  const tb = { Lang: { Exception: { langType: 'Exception' } }, Graphics: { Dc: class {} }, ...toybox };
  return load(ROOT, tb, {}, [...walk(path.join(ENGINE, 'widgets/core')), ...walk(path.join(ENGINE, 'widgets/bounds')), file]).globals;
}
const { Flt } = require('../../tools/lib/monkeyc'), f = (v) => new Flt(v), DC = {};
function widget(g, x, works = true) {
  const parts = { provider: new g.FakeProvider(), renderer: new g.FakeRenderer(), action: works === null ? null : new g.FakeAction(works) };
  return { ...parts, widget: new g.Widget(parts.provider, parts.renderer, new g.RectBounds(f(x), f(100), f(40), f(20)), parts.action) };
}

test('a widget reads its data only in update() and draws the stored value', () => {
  const g = engine(), w = widget(g, 100);
  w.widget.update(); w.widget.draw(DC); w.widget.draw(DC);
  assert.strictEqual(w.provider.reads, 1); assert.deepStrictEqual(w.renderer.drawn, [1, 1]);
});
test('a hidden widget does not read, draw or react, and is up to date when shown again', () => {
  const g = engine(), w = widget(g, 100);
  w.widget.setVisible(false); w.widget.update(); w.widget.draw(DC);
  assert.strictEqual(w.widget.onLongPress(100, 100), false);
  assert.deepStrictEqual([w.widget.isVisible(), w.provider.reads, w.renderer.drawn.length, w.action.runs], [false, 0, 0, 0]);
  w.widget.setVisible(true); w.widget.draw(DC); assert.deepStrictEqual(w.renderer.drawn, [1]);
});
test('bounds: rectangles and circles, edges included', () => {
  const g = engine(), rect = new g.RectBounds(f(100), f(50), f(40), f(20)), circle = new g.CircleBounds(f(100), f(50), f(20));
  for (const [x, y, r, c] of [[100, 50, true, true], [120, 60, true, false], [121, 50, false, false], [100, 61, false, true], [120, 50, true, true], [100, 71, false, false]])
    assert.deepStrictEqual([rect.contains(x, y), circle.contains(x, y)], [r, c], `${x}, ${y}`);
});
test('manager: updates and draws all, the topmost widget gets the touch, others only if it refuses', () => {
  const g = engine(), below = widget(g, 100), above = widget(g, 110), m = new g.WidgetManager([below.widget, above.widget]);
  m.update(); m.draw(DC); assert.deepStrictEqual([below.renderer.drawn, above.renderer.drawn], [[1], [1]]);
  assert.strictEqual(m.onLongPress(110, 100), true); assert.deepStrictEqual([below.action.runs, above.action.runs], [0, 1]);
  assert.strictEqual(m.onLongPress(85, 100), true); assert.strictEqual(below.action.runs, 1);
  assert.strictEqual(m.onLongPress(200, 100), false);
  for (const works of [false, null]) {
    const top = widget(g, 100, works), under = widget(g, 100);
    assert.strictEqual(new g.WidgetManager([under.widget, top.widget]).onLongPress(100, 100), true); assert.strictEqual(under.action.runs, 1);
  }
});
test('the engine names no watch face and loads no resources of its own', () => {
  // Settings.*, Shapes.* and Rez.Strings.SettingsTitle are the contract every face fulfils; see ARCHITECTURE.md
  for (const file of [...walk(path.join(ROOT, 'engine'))]) {
    const text = fs.readFileSync(file, 'utf8').replace(/\/\/.*$/gm, '');
    for (const face of fs.readdirSync(path.join(ROOT, 'faces')).filter((d) => !d.startsWith('.'))) {
      const name = /^NAME=(\w+)/m.exec(fs.readFileSync(path.join(ROOT, 'faces', face, 'face.env'), 'utf8'))[1];
      assert.ok(!text.includes(name), `${file} mentions ${name}`);
    }
    for (const [rez] of text.matchAll(/Rez\.\w+\.\w+/g)) assert.strictEqual(rez, 'Rez.Strings.SettingsTitle', file);
  }
});

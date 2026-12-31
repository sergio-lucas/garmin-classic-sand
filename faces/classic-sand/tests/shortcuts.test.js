'use strict';
// Touch and hold on the face opens the watch's own screens.
const test = require('node:test');
const assert = require('node:assert');
const { createWatch } = require('../../../tools/lib/device');

const CALENDAR = 12, BATTERY = 1, STEPS = 2;
/** x and y are fractions of the dial radius from the center. */
async function hold(x, y, options = {}) {
  const w = await createWatch(options), r = w.canvas.width / 2; w.draw();
  const handled = w.delegate.onPress({ getCoordinates: () => [Math.round(r + x * r), Math.round(r + y * r)] });
  assert.strictEqual(handled, w.stats.opened !== undefined);
  return w.stats.opened;
}
test('the date opens the calendar on every screen size and theme', async () => {
  for (const [device, size, amoled] of [['fr265s', 360, true], ['epix2', 416, true], ['fenix9pro51mm', 466, true], ['fenix7s', 240, false], ['fenix7x', 280, false]])
    for (const Theme of [0, 1]) assert.strictEqual(await hold(0.685, 0, { device, size, amoled, settings: { Theme } }), CALENDAR);
});
test('the lower display opens what it shows', async () => {
  assert.strictEqual(await hold(0, 0.312, { settings: { Complication: 0 } }), BATTERY);
  assert.strictEqual(await hold(0, 0.312, { settings: { Complication: 1 } }), STEPS);
  assert.strictEqual(await hold(0, 0.312, { settings: { Complication: 2 } }), undefined);
});
test('the status row opens battery, the logo nothing', async () => {
  for (const x of [-0.37, 0.37]) assert.strictEqual(await hold(x, -0.404, { settings: { UpperDisplay: 1 }, state: { dnd: true, alarms: 1, battery: 100 } }), BATTERY);
  assert.strictEqual(await hold(0, -0.404, { settings: { UpperDisplay: 1 } }), BATTERY);
  assert.strictEqual(await hold(0, -0.404, { settings: { UpperDisplay: 0 } }), undefined);
});
test('the rest of the dial opens nothing', async () => {
  for (const [x, y] of [[0, 0], [-0.7, 0], [0, 0.75], [0, -0.75], [0.6, 0.6]]) assert.strictEqual(await hold(x, y, { settings: { UpperDisplay: 1 } }), undefined);
});
test('watches without the API, or without the screen, ignore the touch', async () => {
  for (const shortcuts of [false, 'refused']) assert.strictEqual(await hold(0.685, 0, { shortcuts }), undefined);
});

'use strict';
const G = require('./geometry');

/** Collects polygons and gives equal ones the same index, so themes share geometry. */
function createRegistry(themes) {
  const hands = [], aod = [], seconds = [], lume = [];
  const add = (list, value) => {
    const key = JSON.stringify(value), i = list.findIndex((v) => JSON.stringify(v) === key);
    return i >= 0 ? i : list.push(value) - 1;
  };
  const flat = (poly) => poly.flat().map((v) => Number(v.toFixed(5)));
  const hand = (t, which, sil) => { const l = G.handLayers(t, which, sil); return add(hands, G.HAND_LAYER_NAMES.map((n) => flat(l[n]))); };
  const refs = themes.map((t) => ({
    styles: Object.fromEntries(Object.entries(t.handStyles).map(([id, s]) => [id, {
      hour: hand(t, 'hour', s.silhouette), minute: hand(t, 'minute', s.silhouette),
      aodHour: add(aod, flat(G.aodHand(t, 'hour', s.silhouette))), aodMinute: add(aod, flat(G.aodHand(t, 'minute', s.silhouette))),
    }])),
    second: add(seconds, flat(G.secondNeedle(t))),
    lume: Object.keys(t.markers.styles).map((id) => add(lume, G.batons(t, id).map((b) => flat(G.place(G.batonLume(b), b.angle).map(([x, y]) => [x, -y]))))),
  }));
  return { hands, aod, seconds, lume, refs };
}
module.exports = { createRegistry };

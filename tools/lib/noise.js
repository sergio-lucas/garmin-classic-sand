'use strict';
// Deterministic seeded noise. The same seed always gives the same texture.
function hash(x, y, seed) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
/** Smooth periodic 1D noise, -1..1, with `cells` samples around the full circle. */
function ring(t, cells, seed) {
  const x = t * cells, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f);
  const a = hash(i % cells, 0, seed), b = hash((i + 1) % cells, 0, seed);
  return (a + (b - a) * s) * 2 - 1;
}
/** White noise per cell, triangular distribution, -1..1. */
const grain = (x, y, seed) => hash(x, y, seed) - hash(x, y, seed + 7919);
module.exports = { hash, ring, grain };

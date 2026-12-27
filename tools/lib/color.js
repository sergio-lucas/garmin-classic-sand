'use strict';
const parse = (hex) => {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) throw new Error(`Invalid color "${hex}", expected #RRGGBB`);
  const n = parseInt(m[1], 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const clamp = (v, a = 0, b = 255) => Math.min(b, Math.max(a, v));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const css = (c, a = 1) => `rgba(${c.map((v) => Math.round(clamp(v))).join(',')},${a})`;
const toInt = (c) => c.reduce((n, v) => (n << 8) | Math.round(clamp(v)), 0);
const toMc = (c) => '0x' + toInt(Array.isArray(c) ? c : parse(c)).toString(16).toUpperCase().padStart(6, '0');

/** Brightness of a metal face. d = cos(angle between face normal and light), -1..1. */
function metal(base, d, contrast) {
  const c = Array.isArray(base) ? base : parse(base);
  if (d >= 0) {
    // Lit side: move toward a tinted highlight. Dark metals need a larger step to read as metal.
    const lum = (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]) / 255;
    const hi = mix(c.map((v) => clamp(v * 1.9 + 34)), [255, 255, 255], 0.25 + 0.55 * lum);
    return mix(c, hi, Math.pow(d, 1.35) * contrast);
  }
  return mix(c, c.map((v) => v * 0.22), Math.pow(-d, 0.9) * contrast);
}
const RAMP_STEPS = 17;
/** Colors for a hand facet, darkest first. The curve keeps the two facets distinct even when a hand points at the light. */
const ramp = (base, contrast) => Array.from({ length: RAMP_STEPS }, (_, i) => {
  const d = (i / (RAMP_STEPS - 1)) * 2 - 1;
  return metal(base, Math.sign(d) * Math.pow(Math.abs(d), 0.6), contrast);
});

module.exports = { parse, clamp, mix, css, toInt, toMc, metal, ramp, RAMP_STEPS };

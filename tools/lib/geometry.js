'use strict';
// Resolution-independent geometry. All values are fractions of the dial radius.
// Hand space: +x = right of the hand, +y = from the dial center toward the tip.

const area = (p) => p.reduce((s, [x, y], i) => { const [u, v] = p[(i + 1) % p.length]; return s + x * v - u * y; }, 0) / 2;

/** Move every edge of a polygon inward by d (outward if negative), with mitred corners. */
function inset(poly, d) {
  const sign = area(poly) > 0 ? 1 : -1;
  const n = poly.length;
  const lines = poly.map(([x, y], i) => {
    const [u, v] = poly[(i + 1) % n];
    const len = Math.hypot(u - x, v - y);
    const nx = (-(v - y) / len) * sign, ny = ((u - x) / len) * sign; // inward normal
    return { nx, ny, c: nx * x + ny * y + d };
  });
  return poly.map((_, i) => {
    const a = lines[(i + n - 1) % n], b = lines[i];
    const det = a.nx * b.ny - a.ny * b.nx;
    if (Math.abs(det) < 1e-9) return [poly[i][0] + b.nx * d, poly[i][1] + b.ny * d];
    return [(a.c * b.ny - b.c * a.ny) / det, (a.nx * b.c - b.nx * a.c) / det];
  });
}

/** Keep the part of a polygon where nx*x + ny*y >= c. */
function clip(poly, nx, ny, c) {
  const out = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length];
    const a = nx * p[0] + ny * p[1] - c, b = nx * q[0] + ny * q[1] - c;
    if (a >= 0) out.push(p);
    if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
  });
  return out;
}
const mirror = (poly) => poly.map(([x, y]) => [-x, y]).reverse();

/** The shoulder sits at a fraction of the length (shoulder) or a fixed distance from the tip (tipR). */
function outline(hand, sil) {
  const h = hand.widthR / 2, L = hand.lengthR;
  const right = [[h * sil.tail, -sil.tailR], [h * sil.neck, sil.neckR], [h, sil.tipR ? L - sil.tipR : L * sil.shoulder]];
  return [...right, [0, L], ...mirror(right)];
}

/** Every polygon of one hour or minute hand, bottom layer first. */
function handLayers(theme, which, silhouetteId) {
  const hand = theme.hands[which], sil = theme.silhouettes[silhouetteId];
  const o = outline(hand, sil);
  const bevel = theme.hands.bevelR * Math.min(1, hand.widthR / 0.075);
  const margin = theme.hands.lumeMarginR * Math.min(1, hand.widthR / 0.099);
  const body = inset(o, bevel);
  const OVER = 0.0015; // tiny overlap hides the antialiasing seam on the ridge
  const lumeAt = (d) => {
    const p = clip(inset(o, d), 0, 1, (sil.lumeStartR || hand.lengthR * sil.lumeStart) + (d - bevel - margin));
    return p;
  };
  const recess = lumeAt(bevel + margin);
  const lume = lumeAt(bevel + margin + 0.004);
  const grow = (d) => clip(inset(o, -d), 0, -1, -(hand.lengthR + Math.min(d, 0.004))); // keep the tip at its specified length
  return {
    shadowWide: grow(0.009),
    outline: o,
    shadowCore: inset(o, 0.006),
    border: grow(0.0035),
    bevelRight: clip(o, 1, 0, -OVER), bevelLeft: clip(o, -1, 0, 0),
    facetRight: clip(body, 1, 0, -OVER), facetLeft: clip(body, -1, 0, 0),
    recess, lume,
    lumeShade: clip(lume, 1, 0, 0),
  };
}
const HAND_LAYER_NAMES = ['shadowWide', 'outline', 'shadowCore', 'border', 'bevelRight', 'bevelLeft', 'facetRight', 'facetLeft', 'recess', 'lume', 'lumeShade'];

/** Seconds hand needle (tapered). The round counterweight is drawn as a ring. */
function secondNeedle(theme) {
  const s = theme.hands.second, h = s.widthR / 2, joint = -s.tailR + s.weightR * 2 - 0.004;
  return [[h, joint], [h, 0], [h * 0.45, s.lengthR], [-h * 0.45, s.lengthR], [-h, 0], [-h, joint]];
}

/** AOD hand: one half of the silhouette. The renderer mirrors it every other minute. */
function aodHand(theme, which, silhouetteId) {
  const gap = theme.aod.handGapR / 2;
  const full = outline(theme.hands[which], theme.silhouettes[silhouetteId]);
  return clip(clip(full, 1, 0, gap), 0, 1, theme.aod.handInnerR);
}

/** Baton polygons for one marker style, in marker space (y = distance from the dial center). */
function batons(theme, styleId) {
  const s = theme.markers.styles[styleId], n = theme.dial.majorMarkers, list = [], date = theme.date;
  for (let i = 0; i < n; i++) {
    const pair = i === 0, w = pair ? s.widthR * 0.86 : s.widthR;
    const offs = pair ? [-(w + s.pairGapR) / 2, (w + s.pairGapR) / 2] : [0];
    for (const dx of offs) {
      const inner = s.quarterInnerR && (i * 4) % n === 0 ? s.quarterInnerR : s.innerR; // 12, 3, 6 and 9 can be shorter
      // The 3 o'clock baton stops short of the date window
      const y0 = date.show && i * 4 === n ? Math.max(inner, date.xR + date.widthR / 2 + 0.020) : inner, y1 = theme.markers.outerR;
      list.push({ hour: i, angle: (i / n) * Math.PI * 2, rect: [[dx - w / 2, y0], [dx + w / 2, y0], [dx + w / 2, y1], [dx - w / 2, y1]], w });
    }
  }
  return list;
}
const LUME_INSET = 0.33; // fraction of the baton width taken by the metal on each side
const batonLume = (b) => inset(b.rect, b.w * LUME_INSET);

/** Marker/hand space to dial space (x right, y down, origin at the center). */
const place = (poly, a) => { const s = Math.sin(a), c = Math.cos(a); return poly.map(([x, y]) => [x * c + y * s, x * s - y * c]); };

module.exports = { inset, clip, mirror, outline, handLayers, HAND_LAYER_NAMES, secondNeedle, aodHand, batons, batonLume, place, area };

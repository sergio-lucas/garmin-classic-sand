"use strict";
const { createCanvas, font, downsample, toCanvas } = require("./raster");
const { parse, clamp, mix, css, metal } = require("./color");
const { hash, ring, grain } = require("./noise");
const G = require("./geometry");

const TAU = Math.PI * 2;
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Compass bearing (0 = up, clockwise) to a unit vector pointing at the light, in screen space. */
const lightVector = (deg) => [
  Math.sin((deg * Math.PI) / 180),
  -Math.cos((deg * Math.PI) / 180),
];

/**
 * Brushed metal: fine rays from the center over broad soft reflections, with a pool of light, up to minuteTrack.outerR.
 * It has no markers or rings, so other faces can use it. Needs dial, lighting.direction and build.seed of a theme.
 */
function paintMetal(ctx, t, W) {
  const R = W / 2,
    q = W / 416,
    d = t.dial,
    mt = d.minuteTrack,
    seed = t.build.seed;
  const base = parse(d.base),
    hi = parse(d.highlight),
    lo = parse(d.shadow),
    light = lightVector(t.lighting.direction);
  const RAYS = 5100,
    turn = Math.atan2(light[1], light[0]) + (3 * Math.PI) / 4; // reflections follow the light
  const rays = Array.from({ length: RAYS }, (_, i) => {
    const a = (i / RAYS) * TAU - turn;
    const v =
      (d.sunburstIntensity / 0.17) *
        (0.09 * Math.cos(2 * a + 1.6) +
          0.047 * Math.sin(5 * a) +
          0.035 * Math.cos(8 * a)) +
      (d.textureIntensity / 0.15) * 0.14 * (hash(i, 0, seed) - 0.5);
    return v > 0
      ? mix(base, mix(hi, [255, 255, 255], 0.5), Math.min(1, v * 1.9))
      : mix(base, lo, Math.min(1, -v * 1.35));
  });
  const img = ctx.createImageData(W, W),
    px = img.data;
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - R,
        dy = y + 0.5 - R,
        o = (y * W + x) * 4;
      px[o + 3] = 255;
      if (Math.hypot(dx, dy) > mt.outerR * R + q) continue;
      const c =
        rays[
          Math.floor((((Math.atan2(dy, dx) + TAU) % TAU) / TAU) * RAYS) % RAYS
        ];
      px[o] = c[0];
      px[o + 1] = c[1];
      px[o + 2] = c[2];
    }
  ctx.putImageData(img, 0, 0);
  // Pool of light toward the light source, darker at the edge
  const glow = ctx.createRadialGradient(
    R + light[0] * 0.24 * R,
    R + light[1] * 0.34 * R,
    2 * q,
    R,
    R,
    mt.innerR * R,
  );
  glow.addColorStop(0, css(hi, 0.19));
  glow.addColorStop(0.72, css(lo, 0));
  glow.addColorStop(1, css(lo, d.vignette * 0.75));
  ctx.beginPath();
  ctx.arc(R, R, mt.innerR * R, 0, TAU);
  ctx.fillStyle = glow;
  ctx.fill();
}

/** Brushed metal with a flat minute track and a thin polished rim. */
function paintBrushed(ctx, t, W) {
  const R = W / 2,
    d = t.dial,
    mt = d.minuteTrack,
    cr = d.chapterRing,
    lo = parse(d.shadow),
    light = lightVector(t.lighting.direction);
  paintMetal(ctx, t, W);
  const circle = (r, style, width) => {
    ctx.beginPath();
    ctx.arc(R, R, r * R, 0, TAU);
    if (width) {
      ctx.lineWidth = width * R;
      ctx.strokeStyle = style;
      ctx.stroke();
    } else {
      ctx.fillStyle = style;
      ctx.fill();
    }
  };
  circle(
    (mt.innerR + mt.outerR) / 2,
    css(mix(lo, [0, 0, 0], 0.6), mt.depth * 1.9),
    mt.outerR - mt.innerR,
  );
  circle(cr.radiusR + cr.widthR / 2, css(parse(t.markers.border)), 1 / 208);
  circle(cr.radiusR, css(parse(cr.color)), cr.widthR / 2);
  const m = metal(cr.color, -0.55, 1),
    rim = ctx.createLinearGradient(
      R - light[0] * -0.72 * R,
      R + light[1] * 0.72 * R,
      R - light[0] * 0.72 * R,
      R - light[1] * 0.72 * R,
    );
  [parse(cr.color), m, metal(cr.color, -0.9, 1), parse(cr.color), m].forEach(
    (c, i) => rim.addColorStop(i / 4, css(c)),
  );
  circle(0.9925, rim, 0.015);
  circle(
    (mt.outerR + 0.985) / 2,
    css(parse(t.markers.border)),
    0.985 - mt.outerR,
  );
}

/** Everything that needs per-pixel shading: brushing, grain, light, vignette and the recessed rings. */
function paintBase(ctx, t, W) {
  const R = W / 2,
    d = t.dial,
    seed = t.build.seed,
    light = lightVector(t.lighting.direction);
  const la = Math.atan2(light[1], light[0]);
  const base = parse(d.base),
    hi = parse(d.highlight),
    lo = parse(d.shadow),
    ringC = parse(d.chapterRing.color);
  const tex = d.textureIntensity / 0.15,
    sun = d.finish === "sunburst";
  const mt = d.minuteTrack,
    cr = d.chapterRing,
    q = W / 416; // q: supersampled pixels per 416-px pixel
  const img = ctx.createImageData(W, W),
    px = img.data;
  for (let y = 0; y < W; y++)
    for (let x = 0; x < W; x++) {
      const dx = (x + 0.5 - R) / R,
        dy = (y + 0.5 - R) / R,
        r = Math.hypot(dx, dy),
        o = (y * W + x) * 4;
      px[o + 3] = 255;
      if (r > 1.004) continue;
      const a = Math.atan2(dy, dx),
        u = (a + Math.PI) / TAU,
        rel = a - la,
        cos = Math.cos(rel);
      // Directional light plus a soft pool of light near the upper-left
      let b =
        0.075 * cos * smooth(0, 0.9, r) +
        0.07 *
          (1 -
            smooth(
              0,
              1.05,
              Math.hypot(dx - light[0] * 0.34, dy - light[1] * 0.34),
            ));
      if (sun) {
        const lobe =
          0.75 * Math.pow(Math.max(0, cos), 5) +
          0.45 * Math.pow(Math.max(0, -cos), 7) -
          0.34 * Math.pow(Math.abs(Math.sin(rel)), 2.2) +
          0.16 * Math.cos(rel * 5 + 0.6);
        const far = smooth(0.02, 0.42, r);
        b += d.sunburstIntensity * lobe * far;
        const lines =
          0.45 * ring(u, 620, seed) +
          0.8 * ring(u, 1700, seed + 1) +
          0.75 * ring(u, 4300, seed + 2);
        const breakup =
          0.72 +
          0.28 *
            ring(r * 0.5 + hash(Math.floor(u * 1700), 3, seed), 9, seed + 5);
        b +=
          0.034 *
          tex *
          lines *
          breakup *
          smooth(0.05, 0.5, r) *
          (1 + 0.6 * Math.abs(cos));
      }
      b +=
        0.05 *
        tex *
        grain(Math.floor(x / (q * 0.85)), Math.floor(y / (q * 0.85)), seed + 3);
      b -= d.vignette * 0.55 * Math.pow(smooth(0.62, 1.02, r), 1.7);

      // Recessed minute track: wall shading on both edges, darker floor
      const wall = (edge, w) => Math.exp(-(((r - edge) / w) ** 2));
      const inTrack =
        smooth(mt.innerR - 0.004, mt.innerR + 0.004, r) *
        (1 - smooth(mt.outerR - 0.004, mt.outerR + 0.004, r));
      b -= mt.depth * inTrack;
      b += mt.depth * 2.2 * cos * wall(mt.outerR, 0.007); // outer wall faces the center: lit at the lower-right
      b += mt.depth * -4.2 * cos * wall(mt.outerR - 0.004, 0.006);
      b -= mt.depth * 1.5 * cos * wall(mt.innerR + 0.005, 0.006) * -1;
      b -= mt.depth * 2.6 * smooth(0, 1, cos) * wall(mt.outerR - 0.016, 0.014); // cast shadow on the floor, light side
      if (r > mt.outerR + 0.004)
        b -= 0.16 + 0.1 * smooth(mt.outerR, 1, r) - 0.1 * cos;

      let c =
        b >= 0
          ? mix(base, hi, Math.min(1, b * 2.1))
          : mix(base, lo, Math.min(1, -b * 1.35));

      // Thin polished chapter ring: a half-round wire with sharp reflections
      const k = (r - cr.radiusR) / (cr.widthR / 2);
      if (Math.abs(k) < 1.9) {
        const under = Math.exp(-((Math.abs(k) - 1.0) ** 2) / 0.18);
        c = mix(c, lo, 0.42 * under * (Math.abs(k) > 0.85 ? 1 : 0.4));
        if (Math.abs(k) < 1.08) {
          const refl =
            0.62 * k * cos +
            0.55 * Math.pow(Math.max(0, Math.cos(rel * 2 + k * 0.7)), 6) -
            0.3 +
            0.35 * (1 - k * k) +
            0.12 * Math.cos(rel * 9);
          c = mix(
            c,
            metal(ringC, clamp(refl, -1, 1), 0.95),
            1 - smooth(0.9, 1.08, Math.abs(k)),
          );
        }
      }
      px[o] = c[0];
      px[o + 1] = c[1];
      px[o + 2] = c[2];
    }
  ctx.putImageData(img, 0, 0);
}

function painter(ctx, t, W) {
  const R = W / 2,
    L = lightVector(t.lighting.direction),
    light = t.lighting;
  const pxu = W / 416; // theme shadow offsets are given in pixels at 416
  const P = (pts) => pts.map(([x, y]) => [R + x * R, R + y * R]);
  const trace = (pts) => {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  };
  const fill = (dialPts, style) => {
    trace(P(dialPts));
    ctx.fillStyle = style;
    ctx.fill();
  };
  /** Contact shadow in screen space: always falls the same way, whatever the marker's rotation. */
  const shadow = (path, height, blur, alpha) => {
    ctx.save();
    ctx.filter = `blur(${(blur * pxu).toFixed(2)}px)`;
    ctx.translate(
      light.shadowOffsetX * height * pxu,
      light.shadowOffsetY * height * pxu,
    );
    ctx.fillStyle = css(parse(light.shadowColor), alpha);
    path();
    ctx.fill();
    ctx.restore();
  };
  const polyShadow = (pts, h, b, a) => shadow(() => trace(P(pts)), h, b, a);
  /** Four bevel faces between an outer and an inner polygon, each lit by its own direction. */
  const bevel = (outer, inner, color, contrast = 1) => {
    const n = outer.length,
      cx = outer.reduce((s, p) => s + p[0], 0) / n,
      cy = outer.reduce((s, p) => s + p[1], 0) / n;
    fill(outer, css(metal(color, 0, contrast)));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n,
        a = outer[i],
        b = outer[j];
      let nx = b[1] - a[1],
        ny = a[0] - b[0];
      const len = Math.hypot(nx, ny);
      nx /= len;
      ny /= len;
      if (nx * ((a[0] + b[0]) / 2 - cx) + ny * ((a[1] + b[1]) / 2 - cy) < 0) {
        nx = -nx;
        ny = -ny;
      }
      fill(
        [a, b, inner[j], inner[i]],
        css(metal(color, nx * L[0] + ny * L[1], contrast)),
      );
    }
  };
  return { R, L, pxu, P, trace, fill, shadow, polyShadow, bevel };
}

function paintTicks(ctx, t, W) {
  const p = painter(ctx, t, W),
    d = t.dial,
    mt = d.minuteTrack;
  const total = d.majorMarkers + d.minorMarkers,
    step = total / d.majorMarkers;
  for (let i = 0; i < total; i++) {
    const major = i % step === 0,
      a = (i / total) * TAU;
    const [w, y0, y1] = major
      ? [0.0185, mt.innerR + 0.012, mt.outerR - 0.012]
      : [0.0085, mt.innerR + 0.022, mt.outerR - 0.02];
    const rect = G.place(
      [
        [-w / 2, y0],
        [w / 2, y0],
        [w / 2, y1],
        [-w / 2, y1],
      ],
      a,
    );
    if (major) {
      p.polyShadow(rect, 0.28, 0.7, 0.5);
      p.bevel(
        rect,
        G.place(
          G.inset(
            [
              [-w / 2, y0],
              [w / 2, y0],
              [w / 2, y1],
              [-w / 2, y1],
            ],
            w * 0.28,
          ),
          a,
        ),
        d.accent,
        0.75,
      );
    } else p.fill(rect, css(parse(t.markers.minorTick), 0.82));
  }
}

function paintBatons(ctx, t, W, styleId) {
  const p = painter(ctx, t, W),
    m = t.markers;
  for (const b of G.batons(t, styleId)) {
    const at = (poly) => G.place(poly, b.angle),
      w = b.w;
    p.polyShadow(at(b.rect), 0.95, 2.6, 0.3);
    p.polyShadow(at(b.rect), 0.5, 1.1, 0.42);
    p.fill(at(b.rect), css(metal(m.border, -0.15, 0.6)));
    const outer = G.inset(b.rect, w * 0.075),
      inner = G.inset(b.rect, w * 0.255);
    p.bevel(at(outer), at(inner), m.metal, 1);
    p.fill(at(G.inset(b.rect, w * 0.255)), css(parse(m.border)));
    // Ivory insert, slightly domed
    const lume = at(G.batonLume(b)),
      q = p.P(lume),
      lc = parse(m.lume);
    const mid = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1]) / 2],
      ext = Math.hypot(q[0][0] - q[2][0], q[0][1] - q[2][1]) / 2;
    const g = ctx.createLinearGradient(
      mid[0] + p.L[0] * ext,
      mid[1] + p.L[1] * ext,
      mid[0] - p.L[0] * ext,
      mid[1] - p.L[1] * ext,
    );
    g.addColorStop(0, css(mix(lc, [0, 0, 0], 0.1)));
    g.addColorStop(0.25, css(lc));
    g.addColorStop(0.7, css(mix(lc, [255, 255, 255], 0.35)));
    g.addColorStop(1, css(mix(lc, [90, 60, 20], 0.1)));
    p.trace(q);
    ctx.fillStyle = g;
    ctx.fill();
  }
}

function paintNumerals(ctx, t, W, styleId, mip) {
  const p = painter(ctx, t, W),
    n = t.numerals,
    R = p.R,
    px = p.pxu;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.lineJoin = "round";
  ctx.font = font(n.weight, 100);
  const cap = ctx.measureText("9").actualBoundingBoxAscent;
  ctx.font = font(n.weight, ((n.heightR * R) / cap) * 100);
  for (const hour of t.markers.styles[styleId].numerals) {
    const a = (hour / 12) * TAU,
      s = String(hour),
      m = ctx.measureText(s);
    const x =
      R +
      Math.sin(a) * n.radiusR * R +
      (m.actualBoundingBoxLeft - m.actualBoundingBoxRight) / 2;
    const y =
      R -
      Math.cos(a) * n.radiusR * R +
      (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    const text = (dx, dy, style, blur) => {
      ctx.save();
      if (blur) ctx.filter = `blur(${blur * px}px)`;
      ctx.fillStyle = style;
      ctx.fillText(s, x + dx * px, y + dy * px);
      ctx.restore();
    };
    if (mip) {
      text(1.5, 1.5, t.id === "sand" ? "#aaaa55" : "#000000");
      text(0, 0, t.id === "sand" ? "#000000" : "#ffffff");
      continue;
    }
    const sc = parse(t.lighting.shadowColor);
    text(
      t.lighting.shadowOffsetX * 0.9,
      t.lighting.shadowOffsetY * 0.9,
      css(sc, 0.32),
      2.4,
    );
    text(
      t.lighting.shadowOffsetX * 0.45,
      t.lighting.shadowOffsetY * 0.45,
      css(sc, 0.42),
      0.9,
    );
    // Polished edge: lit on the light side, dark on the far side
    const edge = ctx.createLinearGradient(
      x + p.L[0] * 22 * px,
      y - 17 * px + p.L[1] * 22 * px,
      x - p.L[0] * 22 * px,
      y - 17 * px - p.L[1] * 22 * px,
    );
    edge.addColorStop(0, css(metal(n.bevel, 1, 1)));
    edge.addColorStop(0.5, css(metal(n.bevel, 0, 1)));
    edge.addColorStop(1, css(metal(n.bevel, -0.8, 1)));
    ctx.strokeStyle = edge;
    ctx.lineWidth = 2.3 * px;
    ctx.strokeText(s, x, y);
    const body = ctx.createLinearGradient(0, y - n.heightR * R, 0, y);
    body.addColorStop(0, css(metal(n.color, 0.45, 1)));
    body.addColorStop(0.55, css(metal(n.color, -0.05, 1)));
    body.addColorStop(1, css(metal(n.color, -0.22, 1)));
    text(0, 0, body);
  }
}

/** On 64-color panels a dark brown or navy would snap to maroon or blue, so use black. */
const ink = (hex, mip) => {
  const c = parse(hex);
  return mip && Math.max(...c) < 64 ? [0, 0, 0] : c;
};

/** Emblem: one flat mountain outline with the theme label below. */
function paintEmblem(ctx, t, W, mip) {
  const e = t.emblem;
  if (!e.show) return;
  const p = painter(ctx, t, W),
    w = e.widthR / 2,
    y = e.yR;
  const peaks = [
    [-1, 0.51],
    [-0.22, -0.51],
    [0.07, -0.12],
    [0.32, -0.41],
    [1, 0.51],
    [0.27, -0.02],
    [0.02, 0.27],
    [-0.22, -0.12],
  ].map(([a, b]) => [a * w, y + b * w]);
  p.fill(peaks, css(ink(e.color, mip)));
  if (!e.label) return;
  const px = p.pxu,
    long = e.label.length > 5;
  ctx.font = font(700, (long ? 10.5 : 14) * px);
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const gap = (long ? 2.6 : 6.2) * px,
    chars = [...e.label],
    widths = chars.map((c) => ctx.measureText(c).width);
  let x =
    p.R - (widths.reduce((a, b) => a + b, 0) + gap * (chars.length - 1)) / 2;
  const ty = p.R + (y + w * 0.5) * p.R + (long ? 17 : 21) * px;
  chars.forEach((c, i) => {
    ctx.fillStyle = css(ink(e.color, mip));
    ctx.fillText(c, x, ty);
    x += widths[i] + gap;
  });
}

function paintDateWindow(ctx, t, W, mip) {
  const d = t.date;
  if (!d.show) return;
  const p = painter(ctx, t, W),
    w = d.widthR / 2,
    h = d.heightR / 2;
  const box = (k, o = 0) => [
    [d.xR - w + k + o, -h + k + o],
    [d.xR + w - k + o, -h + k + o],
    [d.xR + w - k + o, h - k + o],
    [d.xR - w + k + o, h - k + o],
  ];
  // Cut into the dial: the wall is dark on the light side and catches light at the lower right
  const bg = ink(d.background, mip),
    lit = css(mix(parse(d.frame), [255, 255, 255], 0.7)),
    q = p.P(box(0));
  p.fill(box(0, 1 / 208), lit);
  const g = ctx.createLinearGradient(q[0][0], q[0][1], q[2][0], q[2][1]);
  g.addColorStop(0, css(mix(bg, [0, 0, 0], 0.55)));
  g.addColorStop(0.5, css(metal(d.frame, -0.6, 1)));
  g.addColorStop(1, lit);
  p.fill(box(0), mip ? css(bg) : g); // a gradient would break into colored bands on 64 colors
  p.fill(box(2 / 208), css(bg));
}

/** Dither only on 64-color MIP panels, where flat colors would turn pink or purple. AMOLED dials stay clean, without noise. */
const panelColors = (mip) => ({
  palette: mip ? "mip64" : "rgb565",
  dither: mip,
});

/** Render every marker style of a theme at one size. The shaded base is computed once and reused. mip: 64-color panel. */
function renderDials(t, size, { mip = false } = {}) {
  const k = t.build.supersample,
    W = size * k,
    base = createCanvas(W, W);
  (t.dial.finish === "brushed" ? paintBrushed : paintBase)(
    base.getContext("2d"),
    t,
    W,
  );
  paintTicks(base.getContext("2d"), t, W);
  const out = {};
  for (const id of Object.keys(t.markers.styles)) {
    const c = createCanvas(W, W),
      ctx = c.getContext("2d");
    ctx.drawImage(base, 0, 0);
    paintBatons(ctx, t, W, id);
    paintNumerals(ctx, t, W, id, mip);
    paintEmblem(ctx, t, W, mip);
    paintDateWindow(ctx, t, W, mip);
    out[id] = toCanvas(downsample(c, k), panelColors(mip));
  }
  return out;
}

/**
 * Plain dial where the emblem is, to cover it at run time. Same pixels as the dial without its emblem.
 * StatusRenderer.mc works out the same position from status.yR and the image's size.
 */
function renderPlate(t, size, { mip = false } = {}) {
  const k = t.build.supersample,
    W = size * k,
    c = createCanvas(W, W);
  (t.dial.finish === "brushed" ? paintBrushed : paintBase)(
    c.getContext("2d"),
    t,
    W,
  );
  const w = 2 * Math.round((0.24 * size) / 2),
    h = 2 * Math.round((0.118 * size) / 2);
  const x = (size - w) / 2,
    y = Math.floor(size / 2 + (t.status.yR * size) / 2 + 0.5) - h / 2;
  const cut = createCanvas(w * k, h * k);
  cut.getContext("2d").drawImage(c, -x * k, -y * k);
  return toCanvas(downsample(cut, k), { ...panelColors(mip), x, y });
}

/** Center cap with its own soft shadow, transparent background. MIP panels cannot blend, so there it has hard edges and no shadow. */
function renderCap(t, size, { mip = false } = {}) {
  const c = t.cap,
    k = 8,
    native = 2 * Math.ceil((c.radiusR * size) / 2 + 6),
    W = native * k,
    R = (size / 2) * k,
    m = W / 2;
  const cv = createCanvas(W, W),
    ctx = cv.getContext("2d"),
    L = lightVector(t.lighting.direction),
    pxu = (size / 416) * k;
  const disc = (r, style, dx = 0, dy = 0) => {
    ctx.beginPath();
    ctx.arc(m + dx, m + dy, r * R, 0, TAU);
    ctx.fillStyle = style;
    ctx.fill();
  };
  const lin = (r, stops) => {
    const g = ctx.createLinearGradient(
      m + L[0] * r * R,
      m + L[1] * r * R,
      m - L[0] * r * R,
      m - L[1] * r * R,
    );
    stops.forEach(([o, s]) => g.addColorStop(o, css(s)));
    return g;
  };
  if (!mip) {
    ctx.save();
    ctx.filter = `blur(${1.5 * pxu}px)`;
    disc(
      c.radiusR,
      css(parse(t.lighting.shadowColor), 0.5),
      1.2 * pxu,
      1.7 * pxu,
    );
    ctx.restore();
  }
  const r = c.radiusR;
  disc(
    r,
    lin(r, [
      [0, metal(c.ring, 0.8, 1)],
      [0.35, metal(c.ring, 0, 1)],
      [1, metal(c.ring, -0.6, 1)],
    ]),
  );
  disc(
    r * 0.84,
    lin(r * 0.84, [
      [0, metal(c.bevel, 1, 1)],
      [0.4, metal(c.bevel, 0.25, 1)],
      [0.62, metal(c.bevel, -0.35, 1)],
      [1, metal(c.bevel, -0.85, 1)],
    ]),
  );
  disc(
    r * 0.62,
    lin(r * 0.62, [
      [0, metal(c.inner, -0.9, 1)],
      [1, metal(c.inner, 0.55, 1)],
    ]),
  );
  disc(
    r * 0.54,
    lin(r * 0.54, [
      [0, metal(c.inner, 0.75, 1)],
      [0.55, metal(c.inner, 0, 1)],
      [1, metal(c.inner, -0.5, 1)],
    ]),
  );
  disc(
    r * 0.25,
    lin(r * 0.25, [
      [0, metal(c.center, 0.9, 1)],
      [0.6, metal(c.center, 0, 1)],
      [1, metal(c.center, -0.6, 1)],
    ]),
  );
  ctx.save();
  ctx.filter = `blur(${0.35 * pxu}px)`;
  ctx.lineWidth = 1.1 * pxu;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(255,255,255,0.85)";
  const la = Math.atan2(L[1], L[0]);
  ctx.beginPath();
  ctx.arc(m, m, r * 0.735 * R, la - 0.42, la + 0.42);
  ctx.stroke();
  ctx.restore();
  return toCanvas(
    downsample(cv, k),
    mip ? { palette: "mip64", dither: false, hardAlpha: true } : {},
  );
}
module.exports = { renderDials, renderPlate, renderCap, lightVector, paintMetal, panelColors };

'use strict';
// A stand-in for the parts of Toybox this project uses, drawing on a canvas. Any other API name throws.
const fs = require('fs');
const path = require('path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { load, Flt, fail } = require('./monkeyc');

const ROOT = path.join(__dirname, '..', '..');
const LANG = ['Number', 'Float', 'Double', 'Boolean', 'String', 'Array', 'Exception'];
const mcError = (msg) => Object.assign(new Error(msg), { mcException: true });
const f = (v) => new Flt(v);

function readXml(file, tag) {
  const out = [], re = new RegExp(`<${tag}\\s([^>]*?)/?>(?:([^<]*)</${tag}>)?`, 'g'), text = fs.readFileSync(file, 'utf8');
  for (let m; (m = re.exec(text));) out.push({ ...Object.fromEntries([...m[1].matchAll(/([\w:]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])), text: m[2] });
  return out;
}
/** Resource folders for a device, read from monkey.jungle the way the Garmin build does. */
function resourceDirs(device) {
  const lines = fs.readFileSync(path.join(ROOT, 'monkey.jungle'), 'utf8').split('\n').map((l) => /^(#\s*)?([\w.]+)\s*=\s*(.+)$/.exec(l)).filter(Boolean);
  const value = (k) => { const l = lines.find((m) => m[2] === k); return l ? l[3].trim() : null; };
  const base = value('base.resourcePath').split(';'), own = value(`${device}.resourcePath`) || '';
  return [...base, ...own.split(';').filter((p) => p && !p.startsWith('$'))];
}

async function loadResources(device) {
  const rez = { Drawables: {}, Fonts: {}, Strings: {} }, properties = {};
  for (const dir of resourceDirs(device)) for (const file of walkXml(path.join(ROOT, dir))) {
    const here = path.dirname(file);
    for (const b of readXml(file, 'bitmap')) rez.Drawables[b.id] = { kind: 'bitmap', id: b.id, image: await loadImage(path.join(here, b.filename)) };
    for (const s of readXml(file, 'string')) rez.Strings[s.id] = { kind: 'string', text: s.text };
    for (const p of readXml(file, 'property')) properties[p.id] = p.type === 'boolean' ? p.text === 'true' : Number(p.text);
    for (const x of readXml(file, 'font')) rez.Fonts[x.id] = await loadFont(path.join(here, x.filename));
  }
  return { rez, properties };
}
const walkXml = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkXml(path.join(d, e.name)) : e.name.endsWith('.xml') ? [path.join(d, e.name)] : []));

async function loadFont(file) {
  const rows = fs.readFileSync(file, 'utf8').split('\n').map((l) => ({ kind: l.split(' ')[0], ...Object.fromEntries([...l.matchAll(/(\w+)=("[^"]*"|\S+)/g)].map((m) => [m[1], m[2].replace(/"/g, '')])) }));
  const img = await loadImage(path.join(path.dirname(file), rows.find((r) => r.kind === 'page').file));
  const c = createCanvas(img.width, img.height), ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0);
  const d = ctx.getImageData(0, 0, c.width, c.height); // white-on-black to coverage in the alpha channel
  for (let i = 0; i < d.data.length; i += 4) { d.data[i + 3] = d.data[i]; d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; }
  ctx.putImageData(d, 0, 0);
  const chars = new Map(rows.filter((r) => r.kind === 'char').map((r) => [String.fromCodePoint(+r.id), Object.fromEntries(['x', 'y', 'width', 'height', 'xoffset', 'yoffset', 'xadvance'].map((k) => [k, +r[k]]))]));
  return { kind: 'font', page: c, chars, lineHeight: +rows.find((r) => r.kind === 'common').lineHeight };
}

class Bitmap { constructor(r) { this.image = r.image; } getWidth() { return this.image.width; } getHeight() { return this.image.height; } }

/** alpha: device has setFill/setStroke. setColorResets: treat setColor as clearing them (Garmin's docs do not say). */
function makeDcClass({ alpha, setColorResets, stats }) {
  class Dc {
    constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.fg = 0xffffff; this.bg = 0; this.fill = null; this.stroke = null; this.pen = 1; this.clip = null; }
    getWidth() { return this.canvas.width; }
    getHeight() { return this.canvas.height; }
    setAntiAlias() {}
    setColor(fg, bg) { this.fg = fg; this.bg = bg; if (setColorResets) { this.fill = null; this.stroke = null; } }
    setPenWidth(w) { this.pen = +w; }
    setClip(x, y, w, h) { this.clip = [+x, +y, +w, +h]; }
    clearClip() { this.clip = null; }
    paint(fn) { stats.calls++; const c = this.ctx; c.save(); if (this.clip) { c.beginPath(); c.rect(...this.clip); c.clip(); stats.clipArea = Math.max(stats.clipArea, this.clip[2] * this.clip[3]); } fn(c); c.restore(); }
    css(v) { const n = v === null ? (0xff000000 | this.fg) : v; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${(n >>> 24) / 255})`; }
    clear() { this.paint((c) => { c.fillStyle = this.css(0xff000000 | this.bg); c.fillRect(0, 0, this.canvas.width, this.canvas.height); }); }
    fillPolygon(p) {
      if (!Array.isArray(p) || p.length > 64 || p.length < 3) fail(`fillPolygon: ${p && p.length} points (limit 64)`);
      this.paint((c) => { c.beginPath(); p.forEach((q, i) => { if (q.length !== 2 || Number.isNaN(+q[0]) || Number.isNaN(+q[1])) fail('fillPolygon: bad point'); if (i) c.lineTo(+q[0], +q[1]); else c.moveTo(+q[0], +q[1]); }); c.closePath(); c.fillStyle = this.css(this.fill); c.fill(); });
    }
    fillRectangle(x, y, w, h) { this.paint((c) => { c.fillStyle = this.css(this.fill); c.fillRect(+x, +y, +w, +h); }); }
    drawCircle(x, y, r) { this.paint((c) => { c.beginPath(); c.arc(+x, +y, +r, 0, Math.PI * 2); c.lineWidth = this.pen; c.strokeStyle = this.css(this.stroke); c.stroke(); }); }
    drawBitmap(x, y, b) { if (!b || !b.image) fail('drawBitmap: not a bitmap'); this.paint((c) => c.drawImage(b.image, +x, +y)); }
    drawText(x, y, font, text, just) {
      if (!font || font.kind !== 'font') fail('drawText: not a font'); if (typeof text !== 'string') fail('drawText: text is not a String');
      const g = [...text].map((ch) => font.chars.get(ch) || fail(`drawText: "${ch}" is not in the font`));
      const w = g.reduce((s, q) => s + q.xadvance, 0);
      let px = Math.round(+x - (just & 1 ? w / 2 : 0)); const py = Math.round(+y - (just & 4 ? font.lineHeight / 2 : 0));
      if (!w) return;
      const t = createCanvas(w + 8, font.lineHeight), tc = t.getContext('2d'); let u = 4;
      for (const q of g) { tc.drawImage(font.page, q.x, q.y, q.width, q.height, u + q.xoffset, q.yoffset, q.width, q.height); u += q.xadvance; }
      tc.globalCompositeOperation = 'source-in'; tc.fillStyle = this.css(null); tc.fillRect(0, 0, t.width, t.height);
      px -= 4; this.paint((c) => c.drawImage(t, px, py));
    }
  }
  if (alpha) { Dc.prototype.setFill = function (v) { this.fill = v; }; Dc.prototype.setStroke = function (v) { this.stroke = v; }; }
  return Dc;
}

/**
 * Create a simulated watch running the project's Monkey C source.
 * state: { hour, min, sec, day, battery, steps }. amoled: false simulates a MIP watch.
 */
async function createWatch({ device = 'epix2', size = 416, amoled = true, alpha = true, setColorResets = false, state = {}, settings = {} } = {}) {
  const { rez, properties } = await loadResources(device);
  const st = { hour: 10, min: 9, sec: 33, day: 27, battery: 82, steps: 7432, ...state };
  const stats = { calls: 0, clipArea: 0, loads: 0, updatesRequested: 0, sensorReads: 0 };
  const store = { ...properties };
  for (const [k, v] of Object.entries(settings)) { if (!(k in store)) fail(`unknown setting ${k}`); store[k] = v; }
  const Dc = makeDcClass({ alpha, setColorResets, stats });
  const empty = (names) => class { static { for (const n of names) this.prototype[n] = function () { return null; }; } };
  const WatchFace = empty(['initialize', 'onLayout', 'onShow', 'onHide', 'onUpdate', 'onPartialUpdate', 'onEnterSleep', 'onExitSleep']);
  class BufferedBitmap { constructor(o) { this.image = createCanvas(o.width, o.height); this.dc = new Dc(this.image); } getDc() { return this.dc; } getWidth() { return this.image.width; } getHeight() { return this.image.height; } }
  const toybox = {
    Lang: Object.fromEntries(LANG.map((n) => [n, { langType: n }])),
    Math: { PI: new Flt(Math.PI, true), sin: (v) => new Flt(Math.sin(+v), !!v.dbl), cos: (v) => new Flt(Math.cos(+v), !!v.dbl) },
    Application: {
      AppBase: empty(['initialize', 'onStart', 'onStop', 'onSettingsChanged']),
      Properties: {
        getValue: (k) => (k in store ? store[k] : (() => { throw mcError(`InvalidKeyException: ${k}`); })()),
        setValue: (k, v) => { if (!(k in store)) throw mcError(`InvalidKeyException: ${k}`); store[k] = v; },
      },
    },
    WatchUi: {
      WatchFace, WatchFaceDelegate: empty(['initialize', 'onPowerBudgetExceeded']), requestUpdate: () => { stats.updatesRequested++; return null; },
      loadResource: (r) => { stats.loads++; return !r ? fail('loadResource: no such resource') : r.kind === 'bitmap' ? new Bitmap(r) : r.kind === 'font' ? r : r.text; },
    },
    Graphics: {
      Dc, COLOR_TRANSPARENT: -1, TEXT_JUSTIFY_CENTER: 1, TEXT_JUSTIFY_VCENTER: 4, BufferedBitmap,
      createBufferedBitmap: (o) => ({ get: () => new BufferedBitmap(o) }),
    },
    System: {
      getClockTime: () => ({ hour: st.hour, min: st.min, sec: st.sec }),
      getDeviceSettings: () => ({ requiresBurnInProtection: amoled }),
      getSystemStats: () => { stats.sensorReads++; return { battery: f(st.battery) }; },
    },
    ActivityMonitor: { getInfo: () => { stats.sensorReads++; return { steps: st.steps }; } },
    Time: { now: () => ({}), FORMAT_SHORT: 0, Gregorian: { info: () => ({ day: st.day }) } },
  };
  const program = load(ROOT, toybox, rez);
  const app = new program.globals.ClassicSandApp();
  const [view, delegate] = app.getInitialView();
  const canvas = createCanvas(size, size), dc = new Dc(canvas);
  view.onLayout(dc); view.onShow();
  return {
    app, view, delegate, dc, canvas, stats, store, program, state: st,
    set(next) { Object.assign(st, next); return this; },
    settings(next) { Object.assign(store, next); app.onSettingsChanged(); return this; },
    sleep(on = true) { on ? view.onEnterSleep() : view.onExitSleep(); return this; },
    draw() { view.onUpdate(dc); return canvas; },
    partial() { view.onPartialUpdate(dc); return canvas; },
    pixels() { return dc.ctx.getImageData(0, 0, size, size).data; },
  };
}
module.exports = { createWatch, resourceDirs, readXml, ROOT };

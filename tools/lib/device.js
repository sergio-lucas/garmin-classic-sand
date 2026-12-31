'use strict';
// A stand-in for the parts of Toybox this project uses, drawing on a canvas. Any other API name throws.
const fs = require('fs');
const path = require('path');
const { createCanvas, loadImage } = require('@napi-rs/canvas');
const { load, walk, Flt, fail } = require('./monkeyc');

const { ROOT, FACE_DIR } = require('./paths');
const LANG = ['Object', 'Number', 'Float', 'Double', 'Boolean', 'String', 'Array', 'Exception'];
const mcError = (msg) => Object.assign(new Error(msg), { mcException: true });
const f = (v) => new Flt(v);

function readXml(file, tag) {
  const out = [], re = new RegExp(`<${tag}\\s([^>]*?)/?>(?:([^<]*)</${tag}>)?`, 'g'), text = fs.readFileSync(file, 'utf8');
  for (let m; (m = re.exec(text));) out.push({ ...Object.fromEntries([...m[1].matchAll(/([\w:]+)="([^"]*)"/g)].map((a) => [a[1], a[2]])), text: m[2] });
  return out;
}
/** A value of the face's monkey.jungle, also from a commented example line, or null. */
function jungle(key) {
  const lines = fs.readFileSync(path.join(FACE_DIR, 'monkey.jungle'), 'utf8').split('\n').map((l) => /^(#\s*)?([\w.-]+)\s*=\s*(.+)$/.exec(l)).filter(Boolean);
  const line = lines.find((m) => m[2] === key); return line ? line[3].trim().replace(/\$\(engine\)/, () => jungle('engine')) : null;
}
/** Resource folders for a device, relative to the face, read from monkey.jungle the way the Garmin build does. */
function resourceDirs(device) {
  const value = jungle, base = value('base.resourcePath').split(';'), own = value(`${device}.resourcePath`) || '';
  return [...base, ...own.split(';').filter((p) => p && !p.startsWith('$'))];
}

async function loadResources(device) {
  const rez = { Drawables: {}, Fonts: {}, Strings: {}, JsonData: {} }, properties = {};
  for (const dir of resourceDirs(device)) for (const file of walkXml(path.join(FACE_DIR, dir))) {
    const here = path.dirname(file);
    for (const b of readXml(file, 'bitmap')) rez.Drawables[b.id] = { kind: 'bitmap', id: b.id, palette: b.automaticPalette !== 'false', image: await loadImage(path.join(here, b.filename)) };
    for (const s of readXml(file, 'string')) rez.Strings[s.id] = { kind: 'string', text: s.text };
    for (const j of readXml(file, 'jsonData')) rez.JsonData[j.id] = { kind: 'json', text: j.text };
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

class Bitmap { constructor(r) { this.image = r.image; this.palette = r.palette; } getWidth() { return this.image.width; } getHeight() { return this.image.height; } }

/** alpha: device has setFill/setStroke. setColorResets: treat setColor as clearing them (Garmin's docs do not say). */
function makeDcClass({ alpha, setColorResets, stats }) {
  class Dc {
    constructor(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.fg = 0xffffff; this.bg = 0; this.fill = null; this.stroke = null; this.pen = 1; this.clip = null; this.filled = false; }
    getWidth() { return this.canvas.width; }
    getHeight() { return this.canvas.height; }
    setAntiAlias() {}
    setColor(fg, bg) { this.filled = false; this.fg = fg; this.bg = bg; if (setColorResets) { this.fill = null; this.stroke = null; } }
    setPenWidth(w) { this.pen = +w; }
    setClip(x, y, w, h) { this.clip = [+x, +y, +w, +h]; }
    clearClip() { this.clip = null; }
    paint(fn) { stats.calls++; const c = this.ctx; c.save(); if (this.clip) { c.beginPath(); c.rect(...this.clip); c.clip(); stats.clipArea = Math.max(stats.clipArea, this.clip[2] * this.clip[3]); } fn(c); c.restore(); }
    css(v) { if (v === -1) return 'rgba(0,0,0,0)'; /* COLOR_TRANSPARENT, also what opaque white is as a Number */ const n = v === null ? (0xff000000 | this.fg) : v; return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${(n >>> 24) / 255})`; }
    clear() { this.paint((c) => { c.fillStyle = this.css(0xff000000 | this.bg); c.fillRect(0, 0, this.canvas.width, this.canvas.height); }); }
    fillPolygon(p) {
      this.filled = true;
      if (!Array.isArray(p) || p.length > 64 || p.length < 3) fail(`fillPolygon: ${p && p.length} points (limit 64)`);
      this.paint((c) => { c.beginPath(); p.forEach((q, i) => { if (q.length !== 2 || Number.isNaN(+q[0]) || Number.isNaN(+q[1])) fail('fillPolygon: bad point'); if (i) c.lineTo(+q[0], +q[1]); else c.moveTo(+q[0], +q[1]); }); c.closePath(); c.fillStyle = this.css(this.fill); c.fill(); });
    }
    fillRoundedRectangle(x, y, w, h, r) { this.filled = true; this.paint((c) => { c.beginPath(); c.roundRect(+x, +y, +w, +h, +r); c.fillStyle = this.css(this.fill); c.fill(); }); }
    getFontHeight(font) { return font.lineHeight; }
    getTextWidthInPixels(text, font) { if (font.kind === 'font') return [...text].reduce((s, ch) => s + (font.chars.get(ch) || fail(`"${ch}" is not in the font`)).xadvance, 0); this.ctx.font = `${font.px}px sans-serif`; return Math.ceil(this.ctx.measureText(text).width); }
    fillRectangle(x, y, w, h) { this.filled = true; this.paint((c) => { c.fillStyle = this.css(this.fill); c.fillRect(+x, +y, +w, +h); }); }
    fillCircle(x, y, r) { this.filled = true; this.paint((c) => { c.beginPath(); c.arc(+x, +y, +r, 0, Math.PI * 2); c.fillStyle = this.css(this.fill); c.fill(); }); }
    drawCircle(x, y, r) { this.paint((c) => { c.beginPath(); c.arc(+x, +y, +r, 0, Math.PI * 2); c.lineWidth = this.pen; c.strokeStyle = this.css(this.stroke); c.stroke(); }); }
    drawLine(x1, y1, x2, y2) { this.paint((c) => { c.beginPath(); c.moveTo(+x1, +y1); c.lineTo(+x2, +y2); c.lineWidth = this.pen; c.strokeStyle = this.css(this.stroke); c.stroke(); }); }
    drawArc(x, y, r, direction, from, to) { this.paint((c) => { c.beginPath(); c.arc(+x, +y, +r, -Math.trunc(+from) * Math.PI / 180, -Math.trunc(+to) * Math.PI / 180, direction === 0); c.lineWidth = this.pen; c.strokeStyle = this.css(this.stroke); c.stroke(); }); }
    drawBitmap(x, y, b) { if (!b || !b.image) fail('drawBitmap: not a bitmap'); this.paint((c) => c.drawImage(b.image, +x, +y)); }
    drawBitmap2(x, y, b, o) {
      if (!b || !b.image) fail('drawBitmap2: not a bitmap');
      const t = createCanvas(b.image.width, b.image.height), tc = t.getContext('2d'); tc.drawImage(b.image, 0, 0);
      if (o && o[':tintColor'] !== undefined || o && o.tintColor !== undefined) { const v = o[':tintColor'] ?? o.tintColor, d = tc.getImageData(0, 0, t.width, t.height); for (let i = 0; i < d.data.length; i += 4) for (let j = 0; j < 3; j++) d.data[i + j] = d.data[i + j] * ((v >> (16 - 8 * j)) & 255) / 255; tc.putImageData(d, 0, 0); }
      const m = o && (o[':transform'] ?? o.transform);
      if (m && b.palette) fail('drawBitmap2: Source must not use a color palette'); // Garmin's simulator throws this
      this.paint((c) => { c.translate(+x, +y); if (m) { const [a, b2, e, d, f2, g] = m.m; c.transform(a, d, b2, f2, e, g); } c.drawImage(t, 0, 0); });
    }
    drawText(x, y, font, text, just) {
      // Garmin's simulator (epix 2) showed solid blocks for text drawn this way, so do not allow it
      if (this.filled) fail('drawText straight after a fill: set the color again first');
      if (font && font.kind === 'system') { if (typeof text !== 'string') fail('drawText: text is not a String'); stats.texts.push(text); this.paint((c) => { c.font = `${font.px}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = this.css(null); c.fillText(text, +x, +y); }); return; }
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

/** Menus and the view stack, with the behavior described in Garmin's documentation. */
function userInterface(views, stats, empty) {
  class MenuItem { constructor(label, sub, id, options) { Object.assign(this, { label, sub, id, options }); } getId() { return this.id; } setSubLabel(s) { this.sub = s; return null; } }
  class Menu2 {
    initialize(o) { this.title = o.title; this.items = []; return null; }
    addItem(i) { this.items.push(i); return null; }
    findItemById(id) { return this.items.findIndex((i) => i.id === id); }
    getItem(i) { return this.items[i] || null; }
  }
  const Behavior = empty(['initialize', 'onSelect', 'onBack', 'onNextPage', 'onPreviousPage']);
  const top = () => views.at(-1);
  const ui = {
    View: empty(['initialize', 'onShow', 'onUpdate', 'onHide']), Menu2, MenuItem, Menu2InputDelegate: empty(['initialize', 'onSelect']), BehaviorDelegate: Behavior,
    Drawable: class { initialize(o) { Object.assign(this, o); return null; } draw() { return null; } },
    SLIDE_LEFT: 1, SLIDE_RIGHT: 2, SLIDE_UP: 3, SLIDE_DOWN: 4,
    pushView: (view, delegate) => { views.push({ view, delegate }); if (view.onShow) view.onShow(); return null; },
    popView: () => { const { view } = views.pop(); if (view.onHide) view.onHide(); return null; },
    ANIM_TYPE_EASE_IN: 1, ANIM_TYPE_EASE_OUT: 2,
    animate: (object, property, type, start, stop, period, callback) => {
      if (stats.lowPower) fail('WatchUi.animate() in low-power mode crashes a watch face');
      if (+start === +stop) fail('Invalid Value: WatchUi.animate() needs a different start and stop'); // as Garmin's does
      stats.animations.push({ object, property: property.name, start: +start, stop: +stop, period: +period, callback }); object[property.name] = new Flt(+start); return null;
    },
    cancelAllAnimations: () => { stats.animations.length = 0; return null; },
  };
  const press = (key) => top().delegate[{ next: 'onNextPage', previous: 'onPreviousPage', select: 'onSelect', back: 'onBack' }[key]]();
  Object.defineProperties(ui, { press: { value: press }, top: { value: top } });
  return ui;
}

/**
 * Create a simulated watch running the project's Monkey C source.
 * state: { hour, min, sec, day, battery, steps, dnd, alarms }. amoled: false simulates a MIP watch.
 * editor: build with source-editor and give the watch
 * Garmin's watch face editor; pass its active configuration, or null for "none yet".
 * shortcuts: false for a watch before API 4.2.0, 'refused' for one that cannot open the screen.
 * freeMemory: a watch before API 4.0.0, where pictures share the app's memory and this much is left.
 */
async function createWatch({ device = 'epix2', size = 416, amoled = true, alpha = true, setColorResets = false, state = {}, settings = {}, editor, start = null, settingsOnly = false, noBuffers = false, freeMemory = null, shortcuts = true } = {}) {
  const { rez, properties } = await loadResources(device);
  const st = { hour: 10, min: 9, sec: 33, day: 27, battery: 82, steps: 7432, stepGoal: 10000, calories: 1480, heart: 72, floors: 6, floorsGoal: 10, minutes: 95, minutesGoal: 150, dnd: false, alarms: 0, ...state };
  const stats = { calls: 0, clipArea: 0, loads: 0, updatesRequested: 0, sensorReads: 0, texts: [], animations: [], timers: [], lowPower: false };
  const store = { ...properties };
  for (const [k, v] of Object.entries(settings)) { if (!(k in store)) fail(`unknown setting ${k}`); store[k] = v; }
  const Dc = makeDcClass({ alpha, setColorResets, stats });
  const empty = (names) => class { static { for (const n of names) this.prototype[n] = function () { return null; }; } };
  const WatchFace = empty(['initialize', 'onLayout', 'onShow', 'onHide', 'onUpdate', 'onPartialUpdate', 'onEnterSleep', 'onExitSleep']);
  class BufferedBitmap { constructor(o) { this.image = createCanvas(o.width, o.height); this.dc = new Dc(this.image); } getDc() { return this.dc; } getWidth() { return this.image.width; } getHeight() { return this.image.height; } }
  const views = []; // the system's view stack: { view, delegate }
  const ui = userInterface(views, stats, empty);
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
      ...ui, WatchFace, WatchFaceDelegate: class extends empty(['initialize', 'onPowerBudgetExceeded']) { setSelectedComplication(id) { stats.selected = id; return null; } }, requestUpdate: () => { stats.updatesRequested++; return null; },
      loadResource: (r) => { stats.loads++; return !r ? fail('loadResource: no such resource') : r.kind === 'bitmap' ? new Bitmap(r) : r.kind === 'font' ? r : r.kind === 'json' ? JSON.parse(r.text.replace(/-?\d+\.\d+/g, '{"float":$&}'), (_, v) => (v && v.float !== undefined ? f(v.float) : v)) : r.text; },
    },
    Graphics: {
      Dc, FONT_TINY: { kind: 'system', px: size / 11, lineHeight: Math.round(size / 9) }, FONT_XTINY: { kind: 'system', px: size / 13, lineHeight: Math.round(size / 11) }, COLOR_TRANSPARENT: -1, TEXT_JUSTIFY_CENTER: 1, TEXT_JUSTIFY_LEFT: 2, TEXT_JUSTIFY_VCENTER: 4, ARC_COUNTER_CLOCKWISE: 0, ARC_CLOCKWISE: 1, BufferedBitmap,
      FILTER_MODE_POINT: 0, FILTER_MODE_BILINEAR: 1,
      AffineTransform: class {
        initialize() { this.m = [1, 0, 0, 0, 1, 0]; return null; }
        setToRotation(a) { const s = Math.sin(+a), c = Math.cos(+a); this.m = [c, -s, 0, s, c, 0]; return null; }
        translate(x, y) { const [a, b, e, c, d, g] = this.m; this.m = [a, b, a * x + b * y + e, c, d, c * x + d * y + g]; return null; }
      },
      createBufferedBitmap: (o) => (noBuffers ? (() => { throw mcError('graphics pool is full'); })() : { get: () => new BufferedBitmap(o) }),
    },
    Timer: {
      Timer: class {
        initialize() { return null; }
        start(callback, time, repeat) { if (stats.lowPower) fail('Timer.start() in low-power mode crashes a watch face'); this.stop(); stats.timers.push({ timer: this, callback, left: +time, time: +time, repeat }); return null; }
        stop() { stats.timers = stats.timers.filter((t) => t.timer !== this); return null; }
      },
    },
    System: {
      getClockTime: () => ({ hour: st.hour, min: st.min, sec: st.sec }),
      getDeviceSettings: () => ({ requiresBurnInProtection: amoled, doNotDisturb: st.dnd, alarmCount: st.alarms }),
      getSystemStats: () => { stats.sensorReads++; return { battery: f(st.battery), freeMemory }; },
    },
    ActivityMonitor: { getInfo: () => { stats.sensorReads++; return { steps: st.steps, stepGoal: st.stepGoal, calories: st.calories, floorsClimbed: st.floors, floorsClimbedGoal: st.floorsGoal, activeMinutesWeek: st.minutes === null ? null : { total: st.minutes }, activeMinutesWeekGoal: st.minutesGoal }; } },
    Activity: { getActivityInfo: () => { stats.sensorReads++; return { currentHeartRate: st.heart }; } },
    Time: { now: () => ({}), FORMAT_SHORT: 0, Gregorian: { info: () => ({ day: st.day }) } },
  };
  if (freeMemory !== null) delete toybox.Graphics.createBufferedBitmap;
  const configs = { active: editor || null };
  class ComplicationId { constructor(type) { this.type = type; } getType() { return this.type; } }
  if (shortcuts || editor !== undefined) toybox.Complications = {
    Id: ComplicationId, COMPLICATION_TYPE_BATTERY: 1, COMPLICATION_TYPE_STEPS: 2, COMPLICATION_TYPE_CALENDAR_EVENTS: 12, COMPLICATION_TYPE_CALORIES: 5, COMPLICATION_TYPE_HEART_RATE: 6, COMPLICATION_TYPE_FLOORS_CLIMBED: 7, COMPLICATION_TYPE_INTENSITY_MINUTES: 8,
    exitTo: (id) => { if (shortcuts === 'refused') throw mcError('InvalidValueException'); stats.opened = id.getType(); return null; },
  };
  if (editor !== undefined) {
    toybox.Application.WatchFaceConfig = {
      Id: class {}, Settings: Object, Color: Object, ComplicationRef: Object,
      getSettings: (id) => configs[id === null ? 'active' : id.name] || null,
      setSettings: (id, s) => { if (configs.refuse) throw mcError('InvalidValueException'); configs[id === null ? 'active' : id.name] = s; return null; },
    };
  }
  // The same folders as Garmin's build. With the editor, the face's module replaces the engine's empty one.
  const dirs = jungle('base.sourcePath').split(';').map((d) => (editor !== undefined && d.endsWith('/source-basic') ? 'source-editor' : d));
  const files = dirs.flatMap((d) => (d.endsWith('.mc') ? [path.join(FACE_DIR, d)] : walk(path.join(FACE_DIR, d))));
  const [, entry] = /entry="(\w+)"/.exec(fs.readFileSync(path.join(FACE_DIR, 'manifest.xml'), 'utf8'));
  const exclude = (jungle(`round-${size}x${size}.excludeAnnotations`) || jungle('base.excludeAnnotations') || '').split(';');
  const program = load(ROOT, toybox, rez, files, exclude);
  const app = new program.globals[entry]();
  app.onStart(start);
  const [view, delegate] = settingsOnly ? [] : app.getInitialView();
  const canvas = createCanvas(size, size), dc = new Dc(canvas);
  if (view) { view.onLayout(dc); view.onShow(); }
  return {
    app, view, delegate, dc, canvas, stats, store, configs, views, toybox, program, state: st,
    set(next) { Object.assign(st, next); return this; },
    settings(next) { Object.assign(store, next); app.onSettingsChanged(); return this; },
    sleep(on = true) { stats.lowPower = on; on ? view.onEnterSleep() : view.onExitSleep(); return this; },
    draw() { view.onUpdate(dc); return canvas; },
    partial() { view.onPartialUpdate(dc); return canvas; },
    /** Open the on-watch settings the way the system does. */
    openSettings() { const [menu, input] = app.getSettingsView(); views.length = 0; views.push({ view: menu, delegate: input }); return menu; },
    /** Choose a menu row by its key, for example 'HandStyle'. */
    choose(key) { const { view: menu, delegate: input } = views[0]; const row = menu.items.find((r) => r.id === program.globals.Settings.KEYS.indexOf(key)) || fail(`${key} is not in the menu`); input.onSelect(row); return this; },
    /** next, previous, select or back, sent to the view on top. */
    press(key) { ui.press(key); return this; },
    /** Move running animations to this many seconds after their start, and end the finished ones. */
    animateTo(seconds) {
      for (const a of [...stats.animations]) {
        const t = Math.min(1, seconds / a.period), k = 1 - (1 - t) ** 2;
        a.object[a.property] = f(a.start + (a.stop - a.start) * k);
        if (t === 1) { stats.animations.splice(stats.animations.indexOf(a), 1); if (a.callback) a.callback.invoke(); }
      }
      return this;
    },
    /** Let this many milliseconds pass for the running timers. */
    wait(ms) {
      for (const t of [...stats.timers]) { t.left -= ms; if (t.left <= 0) { if (t.repeat) t.left = t.time; else stats.timers.splice(stats.timers.indexOf(t), 1); t.callback.invoke(); } }
      return this;
    },
    /** One update of the preview on top, whatever its animations have reached. */
    frame() { stats.texts.length = 0; ui.top().view.onUpdate(dc); return this; },
    /** Finish the animations, draw the preview on top and return the name of its option, as the menu shows it. */
    preview() { this.animateTo(9); this.frame(); const p = ui.top().view._pages; return program.globals.Settings.labels(p._setting)[p._page].text; },
    pixels() { return dc.ctx.getImageData(0, 0, size, size).data; },
  };
}
module.exports = { createWatch, resourceDirs, readXml, ROOT, FACE_DIR };

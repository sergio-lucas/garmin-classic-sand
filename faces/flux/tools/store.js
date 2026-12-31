'use strict';
// Renders the pictures in store/ for the Connect IQ Store. Every dial is drawn by the project's own Monkey C source.
// Usage: FACE=flux node faces/flux/tools/store.js
const fs = require('fs');
const path = require('path');
const { createCanvas } = require('@napi-rs/canvas');
const { createWatch, FACE_DIR } = require('../../../tools/lib/device');
const { font } = require('../../../tools/lib/raster');
const { COLORS, WIDGETS, dial, launcherIcon } = require('./generate');

const OUT = path.join(FACE_DIR, 'store');
const color = (name) => COLORS.find((c) => c[0] === name)[1], widget = (name) => WIDGETS.find((w) => w[0] === name)[1];
const css = (name) => `#${color(name).toString(16).padStart(6, '0')}`;
const colors = (text, progress = text, hands = 'White') => ({ TextColor: color(text), ProgressColor: color(progress), HandsColor: color(hands) });
const widgets = (left, right, bottom) => ({ LeftWidget: widget(left), RightWidget: widget(right), BottomWidget: widget(bottom) });
const STATE = { hour: 10, min: 10, sec: 0, calories: 1480, steps: 8432, heart: 72, battery: 82, floors: 7, minutes: 95 };

const LOOKS = {
  green: {},
  cyan: { ...colors('Cyan'), ...widgets('Battery', 'Steps', 'Heart rate') },
  orange: { ...colors('White', 'Orange', 'Orange'), ...widgets('Floors climbed', 'Intensity minutes', 'Battery') },
  violet: { ...colors('Violet', 'Pink'), ...widgets('Heart rate', 'Off', 'Steps') },
  clean: { ...colors('Yellow'), ...widgets('Off', 'Off', 'Off') },
};
async function face(look, { size = 416, device = 'epix2', sleep } = {}) {
  const w = await createWatch({ device, size, state: STATE, settings: LOOKS[look] }); if (sleep) w.sleep();
  return w.draw();
}
const large = (look) => face(look, { size: 466, device: 'fenix9pro51mm' });

/** A dial of radius r in a plain dark bezel. Never larger than the picture the watch draws, so it stays sharp. */
function mount(ctx, dial, x, y, r) {
  const rim = r * 1.075, ring = ctx.createLinearGradient(x, y - rim, x, y + rim);
  ring.addColorStop(0, '#6a6d70'); ring.addColorStop(0.5, '#1d1e20'); ring.addColorStop(1, '#3d3f42');
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,0.75)'; ctx.shadowBlur = r * 0.2; ctx.shadowOffsetY = r * 0.07;
  ctx.fillStyle = ring; ctx.beginPath(); ctx.arc(x, y, rim, 0, 7); ctx.fill(); ctx.restore();
  ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(x, y, rim - 2.5, 0, 7); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.clip();
  ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; ctx.drawImage(dial, x - r, y - r, 2 * r, 2 * r); ctx.restore();
}
function backdrop(ctx, w, h, x, y, glow) {
  ctx.fillStyle = '#0c0d0f'; ctx.fillRect(0, 0, w, h);
  const g = ctx.createRadialGradient(x, y, 0, x, y, w * 0.6); g.addColorStop(0, '#34373b'); g.addColorStop(1, 'rgba(12,13,15,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  if (glow) { const c = ctx.createRadialGradient(x, y, 0, x, y, h * 0.62); c.addColorStop(0, `${glow}40`); c.addColorStop(1, `${glow}00`); ctx.fillStyle = c; ctx.fillRect(0, 0, w, h); }
}
function save(file, canvas) {
  const data = file.endsWith('.png') ? canvas.toBuffer('image/png') : canvas.toBuffer('image/jpeg', 93);
  fs.writeFileSync(path.join(OUT, file), data); console.log(`wrote store/${file} ${canvas.width}x${canvas.height} ${Math.round(data.length / 1024)} KB`);
}
/** An opaque copy: JPEG has no transparency. */
function flat(dial, size = dial.width) {
  const c = createCanvas(size, size), x = c.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, size, size);
  x.imageSmoothingQuality = 'high'; x.drawImage(dial, 0, 0, size, size); return c;
}

async function hero() {
  const c = createCanvas(1440, 720), x = c.getContext('2d');
  backdrop(x, 1440, 720, 760, 360, css('Neon green'));
  mount(x, await large('orange'), 1240, 360, 165);
  mount(x, await large('cyan'), 1012, 360, 195);
  mount(x, await large('green'), 715, 360, 233);
  x.fillStyle = '#fff'; x.font = font(400, 104); x.fillText('FLUX', 84, 372);
  x.fillStyle = css('Neon green'); x.fillRect(90, 408, 76, 6);
  x.fillStyle = '#c3c7cb'; x.font = font(400, 25); x.fillText('Analog time.', 88, 462); x.fillText('Your data. Your colors.', 88, 498);
  save('hero-1440x720.jpg', c);
}
async function cover() {
  const c = createCanvas(500, 500), x = c.getContext('2d');
  backdrop(x, 500, 500, 250, 250, css('Neon green')); mount(x, await large('green'), 250, 250, 220);
  save('cover-500x500.jpg', c);
}
if (require.main === module) (async () => {
  fs.mkdirSync(OUT, { recursive: true });
  await hero(); await cover();
  save('device-icon-128x128.png', launcherIcon(dial(466).canvas, 128)); // for the store on the watch
  let n = 1;
  for (const [name, look, options] of [['neon-green', 'green'], ['cyan', 'cyan'], ['orange', 'orange'], ['violet', 'violet'], ['no-widgets', 'clean'], ['always-on', 'green', { sleep: true }]]) save(`screen-${n++}-${name}.jpg`, flat(await face(look, options)));
})().catch((e) => { console.error(e); process.exit(1); });

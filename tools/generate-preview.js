'use strict';
// Renders previews/ by running the project's Monkey C source (see tools/lib/monkeyc.js) on a canvas.
const fs = require('fs');
const path = require('path');
const { createWatch, FACE_DIR } = require('./lib/device');
const { createCanvas, font } = require('./lib/raster');

const OUT = path.join(FACE_DIR, 'previews');
const SHOTS = [
  { file: 'active-100933.png' },
  { file: 'aod-1009.png', sleep: true, state: { sec: 0 } },
  { file: 'time-0630.png', state: { hour: 6, min: 30, sec: 15 } },
  { file: 'time-1159.png', state: { hour: 11, min: 59, sec: 40 } },
  { file: 'time-1200.png', state: { hour: 12, min: 0, sec: 20 } },
  { file: 'atlantic.png', settings: { Theme: 1 } },
  { file: 'atlantic-aod.png', settings: { Theme: 1 }, sleep: true, state: { sec: 0 } },
  { file: 'dark-hands.png', settings: { HandStyle: 2 } },
  { file: 'ivory-pencil-hands.png', settings: { HandStyle: 4 } },
  { file: 'graphite-pencil-hands.png', settings: { HandStyle: 5 } },
  { file: 'status-row.png', settings: { Theme: 1, UpperDisplay: 1, Complication: 1 }, state: { dnd: true, alarms: 1 } },
  { file: 'champagne-hands-long-batons.png', settings: { HandStyle: 3, MarkerStyle: 1, Complication: 1 } },
];
const save = (file, canvas) => { fs.writeFileSync(path.join(OUT, file), canvas.toBuffer('image/png')); console.log('wrote', `previews/${file}`); };

function presentation(active, aod) {
  const c = createCanvas(1120, 640), x = c.getContext('2d');
  const bg = x.createRadialGradient(560, 270, 60, 560, 320, 700);
  bg.addColorStop(0, '#34322F'); bg.addColorStop(1, '#1B1A19'); x.fillStyle = bg; x.fillRect(0, 0, 1120, 640);
  [[active, 292, 'ACTIVE'], [aod, 828, 'ALWAYS-ON']].forEach(([img, cx, label]) => {
    const cy = 288;
    x.save(); x.shadowColor = 'rgba(0,0,0,0.6)'; x.shadowBlur = 40; x.shadowOffsetY = 16; x.fillStyle = '#0B0A0A'; x.beginPath(); x.arc(cx, cy, 222, 0, 7); x.fill(); x.restore();
    const rim = x.createLinearGradient(cx - 160, cy - 160, cx + 160, cy + 160); rim.addColorStop(0, '#6E6962'); rim.addColorStop(0.5, '#2B2927'); rim.addColorStop(1, '#474440');
    x.strokeStyle = rim; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, 221, 0, 7); x.stroke();
    x.save(); x.beginPath(); x.arc(cx, cy, 208, 0, 7); x.clip(); x.drawImage(img, cx - 208, cy - 208); x.restore();
    x.font = font(600, 15); x.fillStyle = '#B8AFA2';
    const gap = 4, w = [...label].reduce((s, ch) => s + x.measureText(ch).width + gap, -gap); let px = cx - w / 2;
    for (const ch of label) { x.fillText(ch, px, 578); px += x.measureText(ch).width + gap; }
  });
  return c;
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const made = {};
  for (const s of SHOTS) {
    const w = await createWatch({ state: s.state, settings: s.settings });
    if (s.sleep) w.sleep();
    made[s.file] = w.draw(); save(s.file, made[s.file]);
  }
  save('presentation.png', presentation(made['active-100933.png'], made['aod-1009.png']));
}
if (require.main === module) main().catch((e) => { console.error(e.message); process.exit(1); });

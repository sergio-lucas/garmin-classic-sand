'use strict';
// Renders previews/ by running the project's Monkey C source on a canvas.
const fs = require('fs');
const path = require('path');
const { createWatch, FACE_DIR } = require('../../../tools/lib/device');
const { COLORS } = require('./generate');

const OUT = path.join(FACE_DIR, 'previews'), color = (name) => COLORS.find((c) => c[0] === name)[1];
const state = { hour: 10, min: 10, sec: 0, calories: 785, steps: 16358, heart: 102 };
const SHOTS = {
  'active.png': {},
  'aod.png': { sleep: true },
  'cyan.png': { settings: { TextColor: color('Cyan'), ProgressColor: color('Cyan') } },
  'mixed.png': { settings: { TextColor: color('White'), ProgressColor: color('Orange'), HandsColor: color('Orange') } },
  'widgets.png': { settings: { LeftWidget: 4, RightWidget: 0, BottomWidget: 6 } },
  'widgets-off.png': { settings: { LeftWidget: 0, RightWidget: 0, BottomWidget: 0 } },
  'mip-240.png': { device: 'fenix7s', size: 240, amoled: false },
  'mip-280.png': { device: 'fenix7x', size: 280, amoled: false },
};
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  for (const [file, { sleep, ...options }] of Object.entries(SHOTS)) {
    const w = await createWatch({ state, ...options }); if (sleep) w.sleep();
    fs.writeFileSync(path.join(OUT, file), w.draw().toBuffer('image/png')); console.log('wrote', `previews/${file}`);
  }
})().catch((e) => { console.error(e); process.exit(1); });

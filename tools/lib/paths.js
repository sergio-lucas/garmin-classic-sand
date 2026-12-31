'use strict';
// Which watch face the tools work on: the FACE variable, else the face whose folder the running script is
// in (its tests), else classic-sand.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const own = /[\\/]faces[\\/]([^\\/]+)[\\/]/.exec(path.relative(ROOT, process.argv[1] || '').replace(/^/, '/'));
const FACE = process.env.FACE || (own && own[1]) || 'classic-sand';
const FACE_DIR = path.join(ROOT, 'faces', FACE);
if (!fs.existsSync(path.join(FACE_DIR, 'face.env'))) throw new Error(`No watch face in ${FACE_DIR}: face.env is missing`);
/** NAME, TITLE and BETA_ID from face.env. */
const face = Object.fromEntries([...fs.readFileSync(path.join(FACE_DIR, 'face.env'), 'utf8').matchAll(/^(\w+)="?([^"\n]*)"?$/gm)].map((m) => [m[1], m[2]]));

module.exports = { ROOT, FACE, FACE_DIR, face };

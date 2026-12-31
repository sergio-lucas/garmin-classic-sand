'use strict';
const fs = require('fs');
const path = require('path');
const { FACE_DIR } = require('./paths');
const ASSETS = path.join(FACE_DIR, 'assets');

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
function merge(parent, child) {
  const out = { ...parent };
  for (const [k, v] of Object.entries(child)) out[k] = isObj(v) && isObj(parent[k]) ? merge(parent[k], v) : v;
  return out;
}

/** Load a theme and resolve its "extends" chain recursively. Child values win; objects merge deeply. */
function loadTheme(id, dir = ASSETS, chain = []) {
  if (chain.includes(id)) throw new Error(`Circular theme inheritance: ${[...chain, id].join(' -> ')}`);
  const file = path.join(dir, `${id}.json`);
  if (!fs.existsSync(file)) throw new Error(`Theme "${id}" not found (${file})`);
  const own = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (own.id !== id) throw new Error(`${file}: "id" must be "${id}"`);
  if (!own.extends) return own;
  const { abstract, ...parent } = loadTheme(own.extends, dir, [...chain, id]);
  return merge(parent, own);
}

/** All selectable (non-abstract) themes, sorted by "order". The position is saved in user settings; 0 is the default. */
function listThemes(dir = ASSETS) {
  const ids = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5));
  const themes = ids.map((id) => loadTheme(id, dir)).filter((t) => !t.abstract).sort((a, b) => a.order - b.order).map(validate);
  themes.forEach((t, i) => { if (t.order !== i) throw new Error(`Theme "${t.id}": "order" values must be 0, 1, 2, ... with no gaps or repeats`); });
  return themes;
}

function validate(t) {
  const need = (ok, msg) => { if (!ok) throw new Error(`Theme "${t.id}": ${msg}`); };
  need(t.dial.majorMarkers > 0 && 60 % t.dial.majorMarkers === 0, 'dial.majorMarkers must divide 60');
  need([0, 60 - t.dial.majorMarkers].includes(t.dial.minorMarkers), 'dial.minorMarkers must be 0 or 60 - majorMarkers');
  need(t.aod.majorMarkers > 0 && 60 % t.aod.majorMarkers === 0, 'aod.majorMarkers must divide 60');
  need(['brushed', 'sunburst', 'matte'].includes(t.dial.finish), `unknown dial.finish "${t.dial.finish}"`);
  need(t.handStyles[t.hands.style], `unknown hands.style "${t.hands.style}"`);
  for (const [k, s] of Object.entries(t.handStyles)) need(t.silhouettes[s.silhouette], `handStyles.${k}: unknown silhouette`);
  return t;
}

/** Colors and silhouette for one hand style. The theme's own style uses the theme's hand colors. */
function resolveHandStyle(theme, styleId) {
  const s = theme.handStyles[styleId];
  const own = styleId === theme.hands.style;
  return {
    silhouette: s.silhouette,
    shade: own ? theme.hands.shade : s.shade || theme.hands.shade,
    mip: s.mip,
    lume: s.lume || null, // null: the theme's own insert color
    edge: own ? theme.hands.edge : s.edge || theme.hands.edge,
  };
}
module.exports = { loadTheme, listThemes, resolveHandStyle, validate, merge, ASSETS };

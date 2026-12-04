// The avatar: an original fighter silhouette with an aura, glowing eyes and
// spiky hair that change per form. Also the small head-only badges.

import { silhouetteMarkup, MIRROR } from './anatomy.js';

const VAR = [1, 0.78, 1.18, 0.9, 1.25, 0.85, 1.1, 0.8, 1.05, 0.92, 1.2];
const rad = (d) => (d * Math.PI) / 180;
const f1 = (n) => Math.round(n * 10) / 10;

function hairPath({ spikes, length }) {
  const cx = 100, cy = 24, rx = 15.6, ry = 18.6;
  const a0 = 188, a1 = -8;
  const step = (a0 - a1) / spikes;
  const pt = (deg, m, lift = 0) => [cx + rx * m * Math.cos(rad(deg)), cy - ry * m * Math.sin(rad(deg)) - lift];
  const out = [];
  for (let i = 0; i < spikes; i++) {
    const v = VAR[i % VAR.length];
    const valley = pt(a0 - i * step, 1);
    const tipDeg = a0 - (i + 0.5) * step;
    const up = Math.sin(rad(tipDeg));            // spikes near the crown rise higher
    const tip = pt(tipDeg, 1 + 0.36 * length * v, 3.5 * length * Math.max(0.3, up));
    // lean the tips toward the back of the head a little
    tip[0] += (tipDeg > 90 ? -1 : 1) * 1.2 * length;
    out.push(valley, tip);
  }
  out.push(pt(a1, 1));
  const pts = out.map(([x, y]) => `${f1(x)},${f1(y)}`).join('L');
  return `M${pts}L113,25 C113.6,18 108,15 100,19.6 C92,15 86.4,18 87,25 Z`;
}

const LOCK = 'M89,24 C86,45 84,66 88,92 C91,68 93,46 95,28 Z';

function flames(seed, rx, ry, cx, cy, n) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (i / (n * 2)) * Math.PI * 2;
    const tip = i % 2 === 0;
    const v = VAR[(i + seed) % VAR.length];
    const m = tip ? 1 + 0.24 * v : 0.82;
    // taller flames toward the top
    const up = Math.max(0, -Math.sin(a));
    pts.push([cx + rx * m * Math.cos(a), cy + ry * m * Math.sin(a) * (1 + (tip ? 0.18 * up : 0))]);
  }
  return 'M' + pts.map(([x, y]) => `${f1(x)},${f1(y)}`).join('L') + 'Z';
}

const BOLTS = [
  'M152,58 l9,-11 l-5,-3 l10,-13',
  'M164,108 l11,-8 l-5,-4 l10,-10',
  'M150,160 l10,-7 l-6,-4 l9,-9',
];

function eyes(color, glow, extra = '') {
  const d = 'M89.4,25.4 L96.6,27.6 L96.2,30.2 L89.8,28.2 Z';
  const s = `fill="${color}" style="filter:drop-shadow(0 0 ${1 + glow * 2.2}px ${color})" ${extra}`;
  return `<path d="${d}" ${s}/><path d="${d}" transform="${MIRROR}" ${s}/>`;
}

/** The big profile avatar. */
export function avatarSVG(form, uid = 'av') {
  const base = form.id === 'base';
  const aAlpha = base ? 0.28 : 0.9;
  const hair = hairPath(form.hair);
  const locks = form.hair.droop
    ? `<path d="${LOCK}" fill="${form.hair.color}"/><path d="${LOCK}" transform="${MIRROR}" fill="${form.hair.color}"/>`
    : '';
  const bolts = BOLTS.slice(0, form.sparks)
    .map((d, i) => `<g class="bolt b${i}"><path d="${d}"/><path d="${d}" transform="${MIRROR}"/></g>`)
    .join('');
  return `<svg class="avatar" viewBox="6 -16 188 250" role="img" aria-label="${form.name} avatar" style="--aura:${form.aura};--aura2:${form.aura2}">
    <defs>
      <radialGradient id="${uid}-g" cx="50%" cy="48%" r="55%">
        <stop offset="0" stop-color="${form.aura2}" stop-opacity="${aAlpha}"/>
        <stop offset=".6" stop-color="${form.aura}" stop-opacity="${aAlpha * 0.8}"/>
        <stop offset="1" stop-color="${form.aura}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${uid}-f" x1="0" y1="1" x2="0" y2="0">
        <stop offset="0" stop-color="${form.aura2}" stop-opacity="${aAlpha}"/>
        <stop offset="1" stop-color="${form.aura}" stop-opacity="${aAlpha * 0.15}"/>
      </linearGradient>
    </defs>
    <g class="aura">
      <path class="flame f2" d="${flames(3, 74, 128, 100, 122, 12)}" fill="url(#${uid}-f)"/>
      <path class="flame f1" d="${flames(0, 62, 112, 100, 122, 10)}" fill="url(#${uid}-f)"/>
      <ellipse cx="100" cy="100" rx="84" ry="118" fill="url(#${uid}-g)"/>
    </g>
    <g class="bolts" stroke="${form.aura}" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${bolts}</g>
    <g class="av-sil">${silhouetteMarkup()}</g>
    <path d="${hair}" fill="${form.hair.color}" class="av-hair"/>
    ${locks}
    ${eyes(form.eyes, form.eyeGlow)}
  </svg>`;
}

/** Head-only badge for the forms grid. kind: earned | dormant | locked */
export function badgeSVG(form, kind = 'earned', uid = 'bd') {
  const locked = kind === 'locked';
  const hairColor = locked ? '#222638' : form.hair.color;
  const eyeColor = locked ? 'none' : form.eyes;
  const ring = locked ? '#2b3047' : form.aura;
  const hair = hairPath({ ...form.hair, length: Math.min(form.hair.length, 1.7) });
  return `<svg class="badge-svg ${kind}" viewBox="66 -12 68 62" aria-hidden="true">
    <defs><radialGradient id="${uid}" cx="50%" cy="50%" r="50%">
      <stop offset="0" stop-color="${locked ? '#171a27' : form.aura2}" stop-opacity="${locked ? 1 : 0.85}"/>
      <stop offset="1" stop-color="${locked ? '#10121b' : form.aura}" stop-opacity="${locked ? 1 : 0.25}"/>
    </radialGradient></defs>
    <circle cx="100" cy="19" r="29" fill="url(#${uid})" stroke="${ring}" stroke-width="1.4"/>
    <path d="M100,6.5 C108.5,6.5 113.5,13 113.5,22 C113.5,28 112,33 108.5,37 C106,40 103,41.5 100,41.5 C97,41.5 94,40 91.5,37 C88,33 86.5,28 86.5,22 C86.5,13 91.5,6.5 100,6.5 Z" fill="${locked ? '#0a0b10' : '#07080c'}"/>
    <path d="${hair}" fill="${hairColor}"/>
    ${locked ? '' : eyes(eyeColor, 0.5)}
  </svg>`;
}

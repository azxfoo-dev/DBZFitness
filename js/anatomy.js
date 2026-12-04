// Body geometry and the muscle chart. The body is built from limb curves
// (a centre line plus a half-width at each point) so every muscle is placed
// relative to its limb and stays inside the silhouette. Only the right half is
// described; the left half is a mirror.

const r1 = (n) => Math.round(n * 10) / 10;
const cr = (p0, p1, p2, p3, t) => {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
};

/** Smooth centre line through control points {x,y,w}; +lateral is away from the body's midline. */
function makeLimb(ctrl, n = 40) {
  const pts = [ctrl[0], ...ctrl, ctrl[ctrl.length - 1]];
  const segs = ctrl.length - 1;
  const raw = [];
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * segs;
    const k = Math.min(Math.floor(u), segs - 1);
    const t = u - k;
    const [a, b, c, d] = [pts[k], pts[k + 1], pts[k + 2], pts[k + 3]];
    raw.push({ x: cr(a.x, b.x, c.x, d.x, t), y: cr(a.y, b.y, c.y, d.y, t), w: Math.max(0.5, cr(a.w, b.w, c.w, d.w, t)) });
  }
  return raw.map((p, i) => {
    const q0 = raw[Math.max(0, i - 1)], q1 = raw[Math.min(n, i + 1)];
    let dx = q1.x - q0.x, dy = q1.y - q0.y;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    return { ...p, nx: dy, ny: -dx };
  });
}

/**
 * A fusiform patch on a limb. t0..t1 run along the limb (0 = start), lo..hi are
 * lateral positions as a share of the half-width (-1 inner, +1 outer).
 */
function band(L, t0, t1, lo, hi, { base = 0.3, p = 0.8 } = {}) {
  const n = L.length - 1;
  const i0 = Math.round(t0 * n), i1 = Math.round(t1 * n);
  const A = [], B = [];
  for (let i = i0; i <= i1; i++) {
    const u = i1 === i0 ? 0.5 : (i - i0) / (i1 - i0);
    const s = base + (1 - base) * Math.pow(Math.sin(Math.PI * u), p);
    const c = (lo + hi) / 2, h = ((hi - lo) / 2) * s;
    const P = L[i];
    A.push([P.x + P.nx * P.w * (c - h), P.y + P.ny * P.w * (c - h)]);
    B.push([P.x + P.nx * P.w * (c + h), P.y + P.ny * P.w * (c + h)]);
  }
  return 'M' + [...A, ...B.reverse()].map(([x, y]) => `${r1(x)},${r1(y)}`).join('L') + 'Z';
}

const outline = (L) => band(L, 0, 1, -1, 1, { base: 1 });
const rr = (x, y, w, h, r) =>
  `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - 2 * r)}a${r},${r} 0 0 1 ${-r},${-r}v${-(h - 2 * r)}a${r},${r} 0 0 1 ${r},${-r}Z`;

// ---- skeleton (viewBox 0 0 200 420, figure centred on x = 100) ----
export const GEO = {
  neck: makeLimb([{ x: 100, y: 34, w: 8 }, { x: 100, y: 46, w: 8 }, { x: 100, y: 58, w: 10 }], 12),
  torso: makeLimb([
    { x: 100, y: 54, w: 10 }, { x: 100, y: 59, w: 16 }, { x: 100, y: 64, w: 28 }, { x: 100, y: 70, w: 38 },
    { x: 100, y: 80, w: 39 }, { x: 100, y: 94, w: 37 }, { x: 100, y: 108, w: 34.5 }, { x: 100, y: 124, w: 31.5 },
    { x: 100, y: 142, w: 28.5 }, { x: 100, y: 160, w: 27.5 }, { x: 100, y: 174, w: 28.5 }, { x: 100, y: 190, w: 33 },
    { x: 100, y: 203, w: 35.5 }, { x: 100, y: 216, w: 22 },
  ], 60),
  armU: makeLimb([{ x: 141, y: 66, w: 10.5 }, { x: 146.5, y: 80, w: 13.5 }, { x: 152, y: 106, w: 11.2 }, { x: 158, y: 128, w: 9 }, { x: 161, y: 140, w: 7.6 }]),
  armF: makeLimb([{ x: 161, y: 140, w: 7.6 }, { x: 164.5, y: 156, w: 8.2 }, { x: 169, y: 178, w: 6.4 }, { x: 172, y: 198, w: 4.6 }]),
  hand: makeLimb([{ x: 172, y: 198, w: 4.6 }, { x: 175, y: 212, w: 4.8 }, { x: 177.5, y: 226, w: 2.6 }], 16),
  thigh: makeLimb([{ x: 119, y: 194, w: 15.5 }, { x: 120.5, y: 213, w: 17.8 }, { x: 122, y: 240, w: 16 }, { x: 123.5, y: 268, w: 12.6 }, { x: 124, y: 288, w: 10.2 }, { x: 123, y: 297, w: 9.4 }]),
  shin: makeLimb([{ x: 123, y: 296, w: 9.2 }, { x: 123, y: 315, w: 10.4 }, { x: 121, y: 345, w: 8 }, { x: 118, y: 372, w: 5.8 }, { x: 117, y: 386, w: 5.2 }]),
};
const FOOT = 'M110,384 L126,384 C129,392 131,402 128,411 L108,412 C106,402 108,392 110,384 Z';
const HEAD = 'M100,6.5 C108.5,6.5 113.5,13 113.5,22 C113.5,28 112,33 108.5,37 C106,40 103,41.5 100,41.5 C97,41.5 94,40 91.5,37 C88,33 86.5,28 86.5,22 C86.5,13 91.5,6.5 100,6.5 Z';
export const HEAD_PATH = HEAD;

const { armU, armF, thigh, shin } = GEO;

const FRONT = {
  trap_upper: ['M103,52 C111,56 124,61 139,68 C135,74 126,75 115,72 C109,66 104,60 103,52 Z'],
  pec_major: ['M101.5,73 C111,69 126,70 140,77 C142,86 139,95 133,101 C124,108 110,110 101.5,107 Z'],
  serratus: [
    'M127,102 L134.5,104.5 L133,110 L126,107.5 Z',
    'M126,111.5 L134,114 L132.5,119.5 L125.5,117 Z',
    'M124.5,121 L131.5,123.5 L130,129 L124,126.5 Z',
  ],
  abs: [rr(102.5, 112, 12.5, 11, 3.5), rr(102.5, 125, 12.5, 11, 3.5), rr(102.5, 138, 12.2, 11, 3.5), rr(102.5, 151, 11.8, 11, 3.5), rr(102.5, 164, 11.2, 10, 3.5)],
  obliques: ['M117,130 C124,128 129.5,134 129,146 C128.5,157 125.5,167 120.5,175 C118,165 117,153 117,143 Z'],
  adductors: [band(thigh, 0.1, 0.62, -1.0, -0.55, { base: 0.5, p: 0.5 })],
  quad_rf: [band(thigh, 0.2, 0.9, -0.5, 0.45, { base: 0.5, p: 0.45 })],
  quad_vl: [band(thigh, 0.2, 0.93, 0.15, 1.02, { base: 0.5, p: 0.45 })],
  quad_vm: [band(thigh, 0.5, 0.97, -1.0, -0.22, { base: 0.25, p: 0.5 })],
  tibialis: [band(shin, 0.08, 0.68, -0.5, 0.7, { base: 0.45, p: 0.5 })],
  forearm_flex: [band(armF, 0.04, 0.82, -0.9, 0.65, { base: 0.45, p: 0.5 })],
  biceps: [band(armU, 0.4, 0.93, -0.7, 0.72, { base: 0.5, p: 0.5 })],
  delt_front: [band(armU, 0.0, 0.45, -1.05, 0.05, { base: 0.55, p: 0.5 })],
  delt_side: [band(armU, 0.0, 0.5, 0.0, 1.05, { base: 0.55, p: 0.5 })],
};

const BACK = {
  trap_upper: ['M101.5,50 C110,53 124,59 139,67 C135,75 125,79 113,79 C105,72 101.5,62 101.5,50 Z'],
  trap_mid: [
    'M101.5,80 L124,76 L131,90 L113,97 L101.5,97 Z',
    'M101.5,124 L117,120 L113,134 L101.5,148 Z',
  ],
  rhomboids: ['M101.5,99 L113,99 L121,106 L118,118 L101.5,122 Z'],
  teres: ['M126,78 L139,75 C141,86 138,96 133,103 L123,106 L121,98 L131,91 Z'],
  lats: ['M136,104 C135,120 131,140 123,156 C119,164 115,169 112,173 L112,158 C113,148 114,138 117,128 C120,118 122,112 124,107 Z'],
  erectors: ['M102,148 C107,150 111,158 111.5,168 C112,180 110,188 107.5,196 L102,196 Z'],
  glutes: ['M102,186 C112,181 126,183 133,193 C137,204 133,217 123,222 C112,225 103,219 102,206 Z'],
  ham_bf: [band(thigh, 0.24, 0.93, -0.02, 1.02, { base: 0.5, p: 0.45 })],
  ham_st: [band(thigh, 0.24, 0.93, -1.02, 0.02, { base: 0.5, p: 0.45 })],
  calves: [band(shin, 0.05, 0.62, -1.0, -0.03, { base: 0.3, p: 0.55 }), band(shin, 0.05, 0.6, 0.03, 1.0, { base: 0.3, p: 0.55 })],
  forearm_ext: [band(armF, 0.04, 0.82, -0.65, 0.9, { base: 0.45, p: 0.5 })],
  triceps: [band(armU, 0.32, 0.95, -0.95, 0.08, { base: 0.45, p: 0.5 }), band(armU, 0.3, 0.93, 0.0, 0.98, { base: 0.45, p: 0.5 })],
  delt_rear: [band(armU, 0.0, 0.46, -1.05, 0.3, { base: 0.55, p: 0.5 })],
  delt_side: [band(armU, 0.0, 0.5, 0.2, 1.05, { base: 0.55, p: 0.5 })],
};

// Draw order matters: later shapes sit on top.
const ORDER = {
  front: ['trap_upper', 'adductors', 'quad_vm', 'quad_vl', 'quad_rf', 'tibialis', 'pec_major', 'obliques', 'abs', 'serratus', 'forearm_flex', 'biceps', 'delt_front', 'delt_side'],
  back: ['calves', 'ham_st', 'ham_bf', 'glutes', 'erectors', 'lats', 'trap_mid', 'rhomboids', 'teres', 'trap_upper', 'forearm_ext', 'triceps', 'delt_rear', 'delt_side'],
};
const SHAPES = { front: FRONT, back: BACK };
export const MIRROR = 'translate(200 0) scale(-1 1)';
export const muscleIds = (view) => ORDER[view];

const both = (d, extra = '') => `<path d="${d}" ${extra}/><path d="${d}" transform="${MIRROR}" ${extra}/>`;

/** The dark body shape: head, neck, torso, arms, legs, feet. */
export function silhouetteMarkup() {
  const parts = [outline(GEO.armU), outline(GEO.armF), outline(GEO.hand), outline(GEO.thigh), outline(GEO.shin), FOOT];
  const layer = [
    `<path d="${outline(GEO.torso)}"/>`,
    `<path d="${outline(GEO.neck)}"/>`,
    `<path d="${HEAD}"/>`,
    ...parts.map((d) => both(d)),
  ].join('');
  // Drawn twice: a stroked copy underneath gives one clean outer edge with no inner seams.
  return `<g class="sil-o">${layer}</g><g class="sil-f">${layer}</g>`;
}

/**
 * view: 'front' | 'back'. paint(id) returns { fill, opacity, glow } for a muscle,
 * or null to leave it unlit.
 */
export function bodySVG(view, paint = () => null, { label = '' } = {}) {
  const groups = ORDER[view].map((id) => {
    const p = paint(id);
    const style = p
      ? `style="--mf:${p.fill};--mo:${p.opacity ?? 1}${p.glow ? `;--gl:${p.glow}` : ''}"`
      : '';
    const cls = p ? (p.glow ? 'mus lit glow' : 'mus lit') : 'mus';
    const paths = SHAPES[view][id].map((d) => both(d)).join('');
    return `<g class="${cls}" data-m="${id}" ${style}>${paths}</g>`;
  }).join('');
  return `<svg class="body-svg" viewBox="0 0 200 420" role="img" aria-label="${label || view + ' view of the body'}">
    <g class="sil">${silhouetteMarkup()}</g>${groups}</svg>`;
}

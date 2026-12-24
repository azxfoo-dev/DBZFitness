import { TUNING, EXERCISES, MUSCLES, FORMS, OVER_9000, LEVEL_NAMES, MUSCLE_GROUPS, buildCustom } from './config.js';
import { computeState, previewGain, muscleLoad, localDate, toDay, fromDay, prNeeded, allExercises, normEx } from './engine.js';
import { lineChart, short, dateLabel } from './charts.js';
import { lookupExercise, getKey, setKey, getModel, setModel, DEFAULT_MODEL, levelSummary } from './ai.js';
import { createLocalStorage, createMemoryStorage, emptyState, currentUserId } from './storage.js';
import { avatarSVG, badgeSVG } from './avatar.js';
import { bodySVG } from './anatomy.js';
import { generateHistory, demoStartLifts } from './demo.js';

const q = new URLSearchParams(location.search);
const DEMO = q.has('demo');
const $app = document.getElementById('app');

let store, S, C;
let tab = q.get('tab') || 'profile';
let draft = null;
let bodyMode = q.get('mode') === 'heat' ? 'heat' : 'glow';
let selMuscle = null;
let modal = null;
let toastMsg = null, toastTimer = null;
let confirmDel = null, confirmReset = false;
let setupVals = null;
let progTab = 'charts';
let chartRange = '90', chartSel = null, liftSel = null, liftSelPt = null;

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('en-AU');
const kg = (n) => String(Math.round(n * 100) / 100);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const exList = () => allExercises(S?.customExercises || []);
const exById = new Proxy({}, { get: (_, id) => exList().find((e) => e.id === id) });
const formById = Object.fromEntries(FORMS.map((f) => [f.id, f]));
const input = () => ({ user: S.user, sessions: S.sessions, holds: S.holds, today: localDate(), settings: S.settings, customExercises: S.customExercises });
const recompute = () => { C = computeState(input()); };
const persist = () => store.save(S);

function toast(msg) {
  toastMsg = msg;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastMsg = null; render(); }, 2800);
}

const musclesOf = (ex) => Object.entries(ex.m).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([m]) => MUSCLES[m]).join(' · ');

// ---------- boot ----------
async function boot() {
  if (DEMO) {
    const start = fromDay(toDay(localDate()) - 100);
    const startLifts = demoStartLifts();
    const sessions = generateHistory({ start, months: 3.3, seed: 5, startLifts });
    const now = new Date();
    sessions.push({ id: 'demo-now', date: localDate(), loggedAt: new Date(now - 70 * 60000).toISOString(), type: 'gym',
      exercises: [{ id: 'bench', weight: 47.5, sets: 3 }, { id: 'lateral_raise', weight: 9, sets: 4 }, { id: 'tricep_pushdown', weight: 25, sets: 3 }] });
    S = { ...emptyState(), user: { id: 'demo', name: 'Demo', bodyweight: 63, startLifts, createdAt: start + 'T09:00:00' }, sessions };
    store = createMemoryStorage(S);
  } else {
    store = createLocalStorage(currentUserId());
    S = (await store.load()) || emptyState();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  }
  if (S.user) recompute();
  render();
  setInterval(() => { if (tab === 'body' && !modal && S.user) render(); }, 60000);
}

// ---------- views ----------
function viewSetup() {
  setupVals ??= {
    name: '', bodyweight: '',
    start: Object.fromEntries(EXERCISES.map((e) => [e.id, e.suggested ?? ''])),
  };
  const rows = EXERCISES.map((e) => `
    <div class="wrow">
      <div class="n">${esc(e.name)}<small>${e.perArm ? 'kg per arm' : 'kg'}</small></div>
      <input type="number" inputmode="decimal" step="0.5" min="0" placeholder="kg" data-setup="${e.id}" value="${esc(setupVals.start[e.id])}" aria-label="${esc(e.name)} starting weight">
    </div>`).join('');
  return `<div class="view">
    <div class="stack" style="margin-top:18px">
      <h1 class="hero-title">Power<br>Level</h1>
      <p class="muted">Your gym log, scored like a fight. Enter the weights you use today. They become your starting point, so nothing earns a PR until you beat them.</p>
    </div>
    <div class="card stack">
      <div class="field"><label for="su-name">Your name</label><input id="su-name" type="text" autocomplete="given-name" value="${esc(setupVals.name)}" data-setup-name></div>
      <div class="field"><label for="su-bw">Bodyweight (kg, optional)</label><input id="su-bw" type="number" inputmode="decimal" value="${esc(setupVals.bodyweight)}" data-setup-bw></div>
    </div>
    <div class="card"><div class="card-head"><h2>Starting weights</h2></div><div class="wgrid">${rows}</div></div>
    <button class="btn" data-act="setup-go">Begin training</button>
  </div>`;
}

function viewProfile() {
  const f = C.shown;
  const last = [...S.sessions].sort((a, b) => (a.date + (a.loggedAt || '')).localeCompare(b.date + (b.loggedAt || ''))).pop();
  const lastGain = last ? C.sessionResults[last.id]?.gain : 0;

  const chips = [];
  if (C.mode === 'hold') chips.push('<span class="chip bad">On hold · power frozen</span>');
  else if (C.mode === 'travel') chips.push('<span class="chip warn">Travel mode · half decay</span>');
  if (C.decaying) chips.push(`<span class="chip bad">Dropping · −${fmt(C.decayToday)} today</span>`);
  else if (C.mode !== 'hold' && C.idle >= 2 && S.sessions.length) chips.push(`<span class="chip warn">Decay starts in ${C.graceLeft + 1} day${C.graceLeft ? 's' : ''}</span>`);
  if (C.streak > 0) chips.push(`<span class="chip gold">${C.streak} week streak</span>`);
  if (lastGain) chips.push(`<span class="chip good">Last session +${fmt(lastGain)}</span>`);
  if (!S.sessions.length) chips.push('<span class="chip">Log your first session to start</span>');

  const nexts = C.nexts;
  const nextItem = (n) => `
      <div class="path" style="--aura:${n.form.aura};--aura2:${n.form.aura2}">
        <div class="next-head">
          ${badgeSVG(n.form, 'locked', 'nx-' + n.form.id)}
          <div class="grow">
            <div class="label">${n.form.alt ? 'Path' : 'Next form'}</div>
            <h2>${esc(n.form.name)}</h2>
            ${n.form.tag ? `<div class="muted small">${esc(n.form.tag)}</div>` : ''}
          </div>
        </div>
        <div class="row between small"><span class="muted">Power</span><span class="num">${fmt(C.power)} / ${fmt(n.powerNeed)}</span></div>
        <div class="bar ${n.powerMet ? 'ok' : ''}" style="margin:6px 0 10px"><i style="width:${Math.round(n.powerPct * 100)}%"></i></div>
        <div class="row between small"><span class="muted">Lifts at target</span><span class="num">${n.liftsMet} / ${n.lifts.length}</span></div>
        <div class="bar ${n.liftsMet === n.lifts.length ? 'ok' : ''}" style="margin:6px 0 0"><i style="width:${n.lifts.length ? Math.round((n.liftsMet / n.lifts.length) * 100) : 100}%"></i></div>
        <details>
          <summary>Lift targets</summary>
          <div class="lifts">${[...n.lifts].sort((a, b) => b.focus - a.focus).map((l) => `
            <div class="lift ${l.met ? 'met' : ''}">
              <span>${esc(l.name)}${l.focus ? ' <em class="focus">focus</em>' : ''}</span><span class="v">${kg(l.have)} / ${kg(l.need)} kg ${l.met ? '✓' : ''}</span>
              <div class="bar slim ${l.met ? 'ok' : ''}"><i style="width:${Math.min(100, Math.round((l.have / l.need) * 100))}%"></i></div>
            </div>`).join('')}</div>
        </details>
      </div>`;
  const nextBlock = nexts.length ? `
    <section class="card">
      ${nexts.length > 1 ? `<div class="card-head"><h2>Choose your path</h2><span class="label">${nexts.length} open</span></div>
        <p class="muted small" style="margin-bottom:12px">Same power level, different lift targets. Unlock the ones that suit the lifts you enjoy. You can earn them all.</p>` : ''}
      <div class="paths">${nexts.map(nextItem).join('')}</div>
    </section>` : `<section class="card"><div class="empty">Every form unlocked. Nothing left to chase but your own limits.</div></section>`;

  const badges = FORMS.map((fm) => {
    const kind = C.accessible[fm.id] ? 'earned' : C.earned[fm.id] ? 'dormant' : 'locked';
    return `<button class="fb ${kind} ${fm.id === f.id ? 'sel' : ''}" data-act="pick-form" data-form="${fm.id}" style="--aura:${fm.aura}" aria-label="${esc(fm.name)} (${kind})">
      ${badgeSVG(fm, kind, 'b-' + fm.id)}<span>${esc(fm.name)}</span>${kind === 'dormant' ? '<em>Dormant</em>' : ''}
    </button>`;
  }).join('');

  return `<div class="view" style="--aura:${f.aura};--aura2:${f.aura2}">
    <section class="stage">
      ${avatarSVG(f, 'av')}
      <div class="stage-label"><div class="formname">${esc(f.name)}</div><small>Tap an unlocked badge below to change your avatar</small></div>
    </section>
    <section class="card power">
      <div class="label">Power level</div>
      <div class="power-num">${fmt(C.power)}</div>
      <div class="chips">${chips.join('')}</div>
    </section>
    ${nextBlock}
    <section class="card">
      <div class="card-head"><h2>Status</h2></div>
      <div class="seg" role="group" aria-label="Training status">
        <button data-act="mode" data-mode="training" aria-pressed="${C.mode === 'training'}">Training</button>
        <button class="tone-travel" data-act="mode" data-mode="travel" aria-pressed="${C.mode === 'travel'}">Travel</button>
        <button class="tone-hold" data-act="mode" data-mode="hold" aria-pressed="${C.mode === 'hold'}">On hold</button>
      </div>
      <p class="muted small" style="margin-top:8px">${C.mode === 'hold' ? 'Sick or injured: your power is frozen until you switch back.' : C.mode === 'travel' ? 'Decay runs at half speed. Log a home workout to reset the clock.' : `Power starts dropping after ${TUNING.graceDays} days without a session.`}</p>
    </section>
    <section class="card">
      <div class="card-head"><h2>Forms</h2><span class="label">${FORMS.filter((x) => C.earned[x.id]).length} / ${FORMS.length}</span></div>
      <div class="forms">${badges}</div>
    </section>
    <section class="card">
      <div class="card-head"><h2>Power over time</h2><span class="label">Last 90 days</span></div>
      ${spark()}
      <button class="linkbtn" data-act="tab" data-tab="lifts" style="margin-top:6px">Full chart and milestones</button>
    </section>
  </div>`;
}

function spark() {
  const pts = C.timeline.slice(-90);
  if (pts.length < 2) return '<div class="empty">Your curve appears after a couple of days.</div>';
  const max = Math.max(...pts.map((p) => p.power), 1);
  const W = 300, H = 76, pad = 4;
  const xy = pts.map((p, i) => [pad + (i / (pts.length - 1)) * (W - 2 * pad), H - pad - (p.power / max) * (H - 2 * pad)]);
  const line = xy.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const [lx, ly] = xy[xy.length - 1];
  return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="Power over the last 90 days">
    <polyline points="${pad},${H - pad} ${line} ${W - pad},${H - pad}" fill="color-mix(in srgb, var(--aura) 18%, transparent)" stroke="none"/>
    <polyline points="${line}" fill="none" stroke="var(--aura)" stroke-width="2" stroke-linejoin="round" vector-effect="non-scaling-stroke"/>
    <circle cx="${lx}" cy="${ly}" r="3.5" fill="var(--aura)"/></svg>`;
}

const activeEx = () => exList().filter((e) => !e.archived);
const cloneGroups = (gs) => gs.map((g) => ({ weight: g.weight, sets: g.sets, reps: g.reps || 8 }));

function freshItem(e) {
  const prev = C.lastGroups[e.id];
  const groups = prev?.length ? cloneGroups(prev) : [{ weight: C.lastLogged[e.id] ?? S.user.startLifts[e.id] ?? 0, sets: 3, reps: 8 }];
  return { on: false, groups };
}

function newDraft() {
  const items = {};
  for (const e of activeEx()) items[e.id] = freshItem(e);
  return { date: localDate(), type: 'gym', items };
}

function draftSession() {
  const d = draft;
  const exercises = d.type === 'home' ? [] : activeEx().filter((e) => d.items[e.id]?.on)
    .map((e) => ({ id: e.id, groups: d.items[e.id].groups.map((g) => ({ weight: g.weight, sets: g.sets, reps: g.reps })) }));
  const today = localDate();
  return { id: 'draft', date: d.date, type: d.type, exercises,
    loggedAt: d.date === today ? new Date().toISOString() : d.date + 'T12:00:00' };
}

const groupsText = (gs) => gs.map((g) => `${g.sets}×${g.reps} @ ${kg(g.weight)}`).join(' · ');
const topOf = (gs) => gs.reduce((m, g) => Math.max(m, g.weight), 0);

function mini(label, val, act, ex, gi) {
  return `<div class="mini"><span class="ml">${label}</span>
    <button data-act="${act}-" data-ex="${ex}" data-g="${gi}" aria-label="Fewer ${label}">−</button><b>${val}</b>
    <button data-act="${act}+" data-ex="${ex}" data-g="${gi}" aria-label="More ${label}">+</button></div>`;
}

function viewLog() {
  draft ??= newDraft();
  for (const e of activeEx()) draft.items[e.id] ??= freshItem(e);
  const d = draft;
  const sess = draftSession();
  const count = sess.exercises.length;
  const ready = d.type === 'home' || count > 0;
  const pv = ready ? previewGain(input(), sess) : null;

  const cards = d.type === 'home' ? `
    <div class="card empty">Home or travel workout: push-ups, bands, anything. It resets your decay clock and earns a smaller amount of power.</div>` :
    activeEx().map((e) => {
      const it = d.items[e.id];
      const top = topOf(it.groups);
      const base = C.prBase[e.id] ?? S.user.startLifts[e.id];
      const isPR = it.on && base && top >= prNeeded(base) - 1e-9;
      const unit = e.perArm ? 'kg per arm' : 'kg';
      const rows = it.on ? it.groups.map((g, gi) => `
        <div class="grp">
          <div class="grp-top">
            <div class="stepper">
              <button data-act="gw-" data-ex="${e.id}" data-g="${gi}" aria-label="Less weight">−</button>
              <input type="number" inputmode="decimal" step="any" min="0" value="${kg(g.weight)}" data-w="${e.id}" data-g="${gi}" aria-label="${esc(e.name)} weight, set group ${gi + 1}">
              <button data-act="gw+" data-ex="${e.id}" data-g="${gi}" aria-label="More weight">+</button>
            </div>
            <div class="unit">${unit}</div>
            ${it.groups.length > 1 ? `<button class="x-btn" data-act="gdel" data-ex="${e.id}" data-g="${gi}" aria-label="Remove this weight">×</button>` : ''}
          </div>
          <div class="grp-bot">${mini('Sets', g.sets, 'gs', e.id, gi)}${mini('Reps', g.reps, 'gr', e.id, gi)}</div>
        </div>`).join('') : '';
      return `<div class="ex ${it.on ? 'on' : ''}">
        <button class="ex-top" data-act="toggle" data-ex="${e.id}" aria-pressed="${it.on}">
          <span class="tick"></span>
          <span class="grow"><div class="ex-name">${esc(e.name)}</div><div class="ex-sub">${it.on ? esc(groupsText(it.groups)) : esc(musclesOf(e))}</div></span>
          ${isPR ? '<span class="pr-tag">NEW PR</span>' : `<span class="small muted num">${kg(top)} kg</span>`}
        </button>
        ${it.on ? `<div class="ex-ctl">${rows}
          <button class="add-w" data-act="gadd" data-ex="${e.id}">+ Add another weight</button></div>` : ''}
      </div>`;
    }).join('') + `<button class="btn ghost" data-act="ex-new">+ Add exercise</button>`;

  const label = ready ? `Finish session <small>+${fmt(pv.gain)} power${pv.prs.length ? ` · ${pv.prs.length} PR${pv.prs.length > 1 ? 's' : ''}` : ''}</small>` : 'Pick today’s exercises';
  return `<div class="view">
    <div class="datebar">
      <div class="seg" role="group" aria-label="Workout type">
        <button data-act="type" data-type="gym" aria-pressed="${d.type === 'gym'}">Gym</button>
        <button data-act="type" data-type="home" aria-pressed="${d.type === 'home'}">Home</button>
      </div>
      <input type="date" value="${d.date}" max="${localDate()}" data-date aria-label="Workout date">
    </div>
    ${cards}
    <div style="height:70px"></div>
  </div>
  <div class="actionbar"><div class="inner"><button class="btn" data-act="finish" ${ready ? '' : 'disabled'}>${label}</button></div></div>`;
}

function heatColor(h) {
  const stops = [[42, 47, 74], [138, 59, 26], [255, 122, 26], [255, 210, 63]];
  const x = Math.min(1, Math.max(0, h)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x)), t = x - i;
  const c = stops[i].map((v, k) => Math.round(v + (stops[i + 1][k] - v) * t));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

function viewBody() {
  const L = muscleLoad(S.sessions, new Date());
  const aura = C.shown.aura;
  const paint = bodyMode === 'glow'
    ? (id) => (L.glow[id] ? { fill: aura, opacity: 0.3 + 0.7 * Math.min(1, L.glow[id]), glow: aura } : null)
    : (id) => (L.heat[id] ? { fill: heatColor(L.heat[id]), opacity: 1 } : null);

  const ids = Object.keys(MUSCLES);
  let list = '';
  if (bodyMode === 'heat') {
    const ranked = ids.filter((m) => L.volume[m]).sort((a, b) => L.volume[b] - L.volume[a]);
    const idle = ids.filter((m) => !L.volume[m]);
    list = `<div class="card"><div class="card-head"><h2>Most to least trained</h2><span class="label">Last ${TUNING.heatDays} days</span></div>
      <div class="rank">${ranked.map((m) => `<div class="rank-row"><span>${MUSCLES[m]}</span><div class="bar slim"><i style="width:${Math.round(L.heat[m] * 100)}%;background:${heatColor(L.heat[m])}"></i></div><span class="v">${L.volume[m].toFixed(1)}</span></div>`).join('') || '<div class="empty">No training logged in this window.</div>'}</div>
      <p class="muted small" style="margin-top:10px">Numbers are weighted sets: secondary muscles count for part of each set.</p>
    </div>
    ${idle.length ? `<div class="card"><div class="card-head"><h2>Not trained yet</h2></div><div class="tags">${idle.map((m) => `<span class="tag">${MUSCLES[m]}</span>`).join('')}</div></div>` : ''}`;
  } else {
    const hot = Object.keys(L.glow).sort((a, b) => L.glow[b] - L.glow[a]);
    list = `<div class="card"><div class="card-head"><h2>Still glowing</h2><span class="label">Fades over ~${TUNING.glowHours}h</span></div>
      ${hot.length ? `<div class="tags">${hot.map((m) => `<span class="tag" style="color:${aura};border-color:${aura}66">${MUSCLES[m]}</span>`).join('')}</div>` : '<div class="empty">Nothing lit right now. Train, then come back to watch it glow.</div>'}</div>`;
  }

  let readout = 'Tap a muscle for details.';
  if (selMuscle) {
    const v = L.volume[selMuscle] || 0;
    const lw = L.lastWorked[selMuscle];
    const ago = lw ? toDay(localDate()) - toDay(lw) : null;
    readout = `<b>${MUSCLES[selMuscle]}</b> · ${v.toFixed(1)} weighted sets in ${TUNING.heatDays} days · ${ago === null ? 'not trained in this window' : ago === 0 ? 'worked today' : `last worked ${ago}d ago`}`;
  }

  return `<div class="view" style="--aura:${aura}">
    <div class="seg" role="group" aria-label="Chart mode">
      <button data-act="bmode" data-mode="glow" aria-pressed="${bodyMode === 'glow'}">Just trained</button>
      <button data-act="bmode" data-mode="heat" aria-pressed="${bodyMode === 'heat'}">${TUNING.heatDays}-day heat map</button>
    </div>
    <div class="card">
      <div class="bodies">
        <figure><figcaption>Front</figcaption>${bodySVG('front', paint)}</figure>
        <figure><figcaption>Back</figcaption>${bodySVG('back', paint)}</figure>
      </div>
      ${bodyMode === 'heat' ? '<div class="legend" style="margin-top:8px"><span>Less</span><i></i><span>More</span></div>' : ''}
      <div class="readout" style="margin-top:8px">${readout}</div>
    </div>
    ${list}
  </div>`;
}

const RANGES = [['30', '30d'], ['90', '90d'], ['365', '1y'], ['all', 'All']];

function nearest(pts, day) {
  let best = pts[0];
  for (const p of pts) if (Math.abs(p.x - day) < Math.abs(best.x - day)) best = p;
  return best;
}

function powerChart() {
  const n = chartRange === 'all' ? Infinity : +chartRange;
  const pts = (n === Infinity ? C.timeline : C.timeline.slice(-n)).map((p) => ({ x: p.day, y: p.power }));
  if (pts.length < 2) return { svg: '<div class="empty">Your chart appears after a couple of days of training.</div>', readout: '' };
  const x0 = pts[0].x;
  const byDay = Object.fromEntries(C.timeline.map((p) => [p.day, p.power]));
  const numbered = C.unlocks.map((u, i) => ({ ...u, n: i + 1, x: toDay(u.date) }));
  const markers = numbered.filter((u) => u.x >= x0).map((u) => ({ key: u.formId, n: u.n, x: u.x, y: byDay[u.x] ?? 0,
    color: formById[u.formId].aura, sel: chartSel?.form === u.formId }));
  const prDays = S.sessions.filter((s) => C.sessionResults[s.id]?.prs.length).map((s) => toDay(s.date));
  let sel = null, readout = 'Tap the chart for a day, or a numbered marker for a form unlock.';
  if (chartSel?.form) {
    const u = numbered.find((m) => m.formId === chartSel.form);
    if (u) { sel = { x: u.x, y: byDay[u.x] ?? 0 }; readout = `<b>${esc(formById[u.formId].name)}</b> unlocked ${dateLabel(u.x, 0, true)} at ${fmt(byDay[u.x] ?? 0)} power`; }
  } else if (chartSel?.day) {
    const p = nearest(pts, chartSel.day);
    sel = p;
    const ss = S.sessions.filter((x) => toDay(x.date) === p.x);
    const gain = ss.reduce((a, x) => a + (C.sessionResults[x.id]?.gain || 0), 0);
    readout = `<b>${dateLabel(p.x, 0, true)}</b> · ${fmt(p.y)} power${ss.length ? ` · session +${fmt(gain)}` : ''}`;
  }
  const svg = lineChart({ pts, id: 'pc', markers, prDays, sel, label: 'Power level over time with form unlocks' });
  return { svg, readout };
}

function liftChart() {
  const list = exList();
  if (!list.length) return '';
  const ex = list.find((e) => e.id === liftSel) || list[0];
  const start = S.user.startLifts[ex.id];
  const created = toDay(S.user.createdAt.slice(0, 10));
  const best = new Map();
  for (const s of S.sessions) {
    const hit = (s.exercises || []).find((e) => e.id === ex.id);
    if (!hit) continue;
    const top = normEx(hit).top;
    if (top > 0) best.set(toDay(s.date), Math.max(best.get(toDay(s.date)) || 0, top));
  }
  const days = [...best.keys()].sort((a, b) => a - b);
  const pts = [];
  if (start > 0) pts.push({ x: Math.min(created, days[0] ?? created), y: start });
  for (const dd of days) pts.push({ x: dd, y: best.get(dd) });
  const prs = [];
  for (const s of S.sessions) for (const pr of C.sessionResults[s.id]?.prs || []) if (pr.id === ex.id) prs.push({ x: toDay(s.date), y: pr.weight });
  const opts = list.map((e) => `<option value="${e.id}" ${e.id === ex.id ? 'selected' : ''}>${esc(e.name)}</option>`).join('');
  let body, readout = '';
  if (pts.length < 2) body = `<div class="empty">Log ${esc(ex.name)} to see its curve.</div>`;
  else {
    let sel = null;
    if (liftSelPt) { sel = nearest(pts, liftSelPt); readout = `<b>${dateLabel(sel.x, 0, true)}</b> · ${kg(sel.y)} kg${ex.perArm ? ' per arm' : ''}`; }
    else readout = `Best ${kg(Math.max(...pts.map((p) => p.y)))} kg · started at ${kg(start)} kg · ${C.prCount[ex.id] || 0} PR${(C.prCount[ex.id] || 0) === 1 ? '' : 's'}`;
    body = lineChart({ pts, id: 'lc', step: true, yMin: 0, dots: prs, sel, baseline: start, yFmt: (v) => short(v), label: `${ex.name} top weight over time` });
  }
  return `<div class="card">
    <div class="card-head"><h2>Lift history</h2><span class="label">Top weight per session</span></div>
    <select class="pick" data-lift aria-label="Exercise">${opts}</select>
    ${body}
    <div class="readout">${readout}</div>
  </div>`;
}

function prView() {
  const day = (d) => dateLabel(toDay(d), 0, true);
  const sorted = [...S.sessions].sort((a, b) => (a.date + (a.loggedAt || '')).localeCompare(b.date + (b.loggedAt || '')));
  const all = [], bestOn = {}, top = {};
  for (const s of sorted) {
    for (const raw of s.exercises || []) {
      const e = normEx(raw);
      if (e.top > (top[e.id] ?? S.user.startLifts[e.id] ?? 0)) { top[e.id] = e.top; bestOn[e.id] = s.date; }
    }
    for (const pr of C.sessionResults[s.id]?.prs || []) {
      const hit = (s.exercises || []).find((x) => x.id === pr.id);
      const g = hit && normEx(hit).groups.find((x) => x.weight === pr.weight);
      all.push({ ...pr, date: s.date, reps: g?.reps ? `${g.sets}×${g.reps}` : '' });
    }
  }
  all.reverse();

  const records = exList().map((e) => {
    const start = S.user.startLifts[e.id];
    const best = C.maxLogged[e.id] ?? start;
    return `<div class="lrow">
      <span class="n">${esc(e.name)}</span><span class="v">${kg(best)} kg${e.perArm ? ' per arm' : ''}</span>
      <span class="muted small">${bestOn[e.id] ? `Set ${day(bestOn[e.id])}` : 'Starting weight, not beaten yet'}</span>
      <span class="muted small" style="text-align:right">${best > start ? '+' + kg(best - start) + ' kg' : '—'}</span>
    </div>`;
  }).join('');

  const log = all.map((p) => `<div class="hrow">
      <span class="d">${esc(exById[p.id]?.name || p.id)}</span>
      <span class="g">${kg(p.prev)} → ${kg(p.weight)} kg</span>
      <div class="x muted small">${day(p.date)}${p.reps ? ` · ${p.reps}` : ''} · +${fmt(p.bonus)} power</div>
    </div>`).join('');

  return `<div class="card"><div class="card-head"><h2>Current records</h2><span class="label">Heaviest logged</span></div>${records}</div>
    <div class="card"><div class="card-head"><h2>PR history</h2><span class="label">${all.length} total</span></div>
      <div class="hist">${log || '<div class="empty">No PRs yet. Beat a starting weight by 0.5 kg or 2.5%, whichever is bigger.</div>'}</div></div>`;
}

function viewLifts() {
  const nx = C.nexts[0];
  const need = nx ? Object.fromEntries(nx.lifts.map((l) => [l.id, l])) : {};
  const rows = exList().map((e) => {
    const start = S.user.startLifts[e.id];
    const best = C.maxLogged[e.id] ?? start;
    const n = need[e.id];
    return `<div class="lrow">
      <span class="n">${esc(e.name)}</span><span class="v">${kg(best)} kg</span>
      <span class="muted small">Start ${kg(start)} · ${C.prCount[e.id] || 0} PR${(C.prCount[e.id] || 0) === 1 ? '' : 's'}${n ? ` · next form: ${kg(n.need)}` : ''}</span>
      <span class="muted small" style="text-align:right">${best > start ? '+' + kg(best - start) : '—'}</span>
      ${n ? `<div class="bar slim ${n.met ? 'ok' : ''}"><i style="width:${Math.min(100, Math.round((n.have / n.need) * 100))}%"></i></div>` : ''}
    </div>`;
  }).join('');

  const hist = [...S.sessions].sort((a, b) => (b.date + (b.loggedAt || '')).localeCompare(a.date + (a.loggedAt || ''))).slice(0, 40).map((s) => {
    const r = C.sessionResults[s.id];
    const when = new Date(s.date + 'T12:00:00').toLocaleDateString('en-AU', { weekday: 'short', day: 'numeric', month: 'short' });
    return `<div class="hrow">
      <span class="d">${when} · ${s.type === 'home' ? 'Home workout' : `${s.exercises.length} exercises`}</span>
      <span class="g">+${fmt(r?.gain || 0)}</span>
      <div class="x">${(r?.prs || []).map((p) => `<span class="chip gold">PR ${esc(exById[p.id]?.name || p.id)} ${kg(p.weight)}</span>`).join('')}
        ${confirmDel === s.id ? `<button class="linkbtn warn" data-act="del" data-id="${s.id}">Tap again to delete</button>` : `<button class="linkbtn" data-act="del" data-id="${s.id}">Delete</button>`}</div>
    </div>`;
  }).join('');

  const toggle = `<div class="seg" role="group" aria-label="Progress view">
      <button data-act="ptab" data-v="charts" aria-pressed="${progTab === 'charts'}">Charts</button>
      <button data-act="ptab" data-v="prs" aria-pressed="${progTab === 'prs'}">PRs</button>
    </div>`;
  if (progTab === 'prs') return `<div class="view">${toggle}${prView()}</div>`;

  const pc = powerChart();
  const byDay = Object.fromEntries(C.timeline.map((p) => [p.day, p.power]));
  const miles = [...C.unlocks].map((u, i) => ({ ...u, n: i + 1 })).reverse().map((u) => {
    const f = formById[u.formId];
    return `<button class="mile" data-act="mile" data-form="${u.formId}" style="--aura:${f.aura}">
      <span class="dot">${u.n}</span><span class="grow"><b>${esc(f.name)}</b><small>${dateLabel(toDay(u.date), 0, true)}</small></span>
      <span class="num small">${fmt(byDay[toDay(u.date)] ?? 0)}</span></button>`;
  }).join('');

  return `<div class="view">
    ${toggle}
    <div class="card">
      <div class="card-head"><h2>Power over time</h2><span class="label">${fmt(C.power)} now · peak ${fmt(C.peak)}</span></div>
      <div class="seg" role="group" aria-label="Chart range">${RANGES.map(([v, l]) => `<button data-act="range" data-v="${v}" aria-pressed="${chartRange === v}">${l}</button>`).join('')}</div>
      ${pc.svg}
      <div class="readout">${pc.readout}</div>
      <div class="legend2"><span><i class="mk-d"></i>Form unlocked</span><span><i class="pr-d"></i>PR day</span></div>
    </div>
    <div class="card"><div class="card-head"><h2>Milestones</h2><span class="label">${C.unlocks.length} unlocked</span></div>
      <div class="miles">${miles || '<div class="empty">Forms you unlock will be logged here with the date and your power at the time.</div>'}
        <div class="mile start"><span class="dot">0</span><span class="grow"><b>Started training</b><small>${dateLabel(toDay(S.user.createdAt.slice(0, 10)), 0, true)}</small></span></div></div></div>
    ${liftChart()}
    <div class="card"><div class="card-head"><h2>Lifts</h2><span class="label">Best logged</span></div>${rows}</div>
    <div class="card"><div class="card-head"><h2>Sessions</h2><span class="label">${S.sessions.length} total</span></div>
      <div class="hist">${hist || '<div class="empty">No sessions yet.</div>'}</div></div>
  </div>`;
}

function viewSettings() {
  const rows = exList().map((e) => `<div class="wrow">
    <div class="n">${esc(e.name)}<small>${e.perArm ? 'kg per arm' : 'kg'}</small></div>
    <input type="number" inputmode="decimal" step="0.5" min="0" value="${kg(S.user.startLifts[e.id] ?? 0)}" data-start="${e.id}" aria-label="${esc(e.name)} starting weight">
  </div>`).join('');
  return `<div class="view">
    <div class="card stack">
      <div class="card-head"><h2>You</h2></div>
      <div class="field"><label for="st-name">Name</label><input id="st-name" type="text" value="${esc(S.user.name)}" data-name></div>
      <div class="field"><label for="st-wk">Sessions per week to keep your streak</label>
        <div class="stepper"><button data-act="wk-" aria-label="Fewer">−</button><input id="st-wk" type="number" value="${S.settings.weeklyTarget}" data-wk readonly><button data-act="wk+" aria-label="More">+</button></div></div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Starting weights</h2></div>
      <p class="muted small" style="margin-bottom:10px">Form targets are a multiple of these, and PRs are measured against them. Change them only if you entered them wrong.</p>
      <div class="wgrid">${rows}</div>
    </div>
    <div class="card">
      <div class="card-head"><h2>Your exercises</h2><span class="label">${(S.customExercises || []).length} custom</span></div>
      <p class="muted small" style="margin-bottom:10px">Add your own lifts and choose the muscles they train. They score PRs and light up the body chart, but never block a form. Hiding keeps your history.</p>
      ${(S.customExercises || []).map((c) => { const e = buildCustom(c); return `<div class="lrow"><span class="n">${esc(e.name)}${c.archived ? ' <em class="focus">hidden</em>' : ''}</span>
        <span class="v"><button class="linkbtn" data-act="ex-edit" data-id="${e.id}">Edit</button> <button class="linkbtn" data-act="ex-hide" data-id="${e.id}">${c.archived ? 'Show' : 'Hide'}</button></span>
        <span class="muted small">${esc(musclesOf(e) || 'No muscles chosen')}</span></div>`; }).join('')}
      <button class="btn ghost" data-act="ex-new" style="margin-top:10px">+ Add exercise</button>
    </div>
    <div class="card stack">
      <div class="card-head"><h2>AI exercise lookup</h2><span class="label">${getKey() ? 'Key saved' : 'Off'}</span></div>
      <p class="muted small">Optional. With your own Google Gemini API key, new exercises fill in their muscles from just a name. The key stays on this phone (it is not in your backups) and is sent only to Google.</p>
      <div class="field"><label for="st-key">Gemini API key</label><input id="st-key" type="password" autocomplete="off" placeholder="${getKey() ? 'Saved. Paste a new key to replace' : 'Paste key'}" data-aikey></div>
      <div class="field"><label for="st-model">Model</label><input id="st-model" type="text" value="${esc(getModel())}" data-aimodel autocapitalize="off" autocorrect="off"></div>
      ${getKey() ? '<button class="btn ghost" data-act="ai-clear">Remove saved key</button>' : ''}
    </div>
    <div class="card stack">
      <div class="card-head"><h2>Your data</h2></div>
      <p class="muted small">Everything is stored on this phone. Export a backup now and then, and before switching phones.</p>
      <button class="btn ghost" data-act="export">Export backup</button>
      <label class="btn ghost" style="cursor:pointer">Import backup<input type="file" accept="application/json,.json" data-import hidden></label>
      <button class="btn danger" data-act="reset">${confirmReset ? 'Tap again to erase everything' : 'Erase all data'}</button>
    </div>
    <div class="card"><div class="card-head"><h2>Install</h2></div>
      <p class="muted small">Open the menu in Safari or Chrome and choose Add to Home Screen. It then opens full screen and works without signal.</p></div>
  </div>`;
}

const ICONS = {
  profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4.5 4-6.5 8-6.5s7 2 8 6.5"/>',
  log: '<path d="M4 9v6M7 7v10M17 7v10M20 9v6M7 12h10"/>',
  body: '<circle cx="12" cy="4.5" r="2.2"/><path d="M7 9h10M9 9l-1 6M15 9l1 6M10 9v12M14 9v12M10 21h-1M14 21h1"/>',
  lifts: '<path d="M3 4v16h18"/><path d="M7 15l4-5 3 3 6-8"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
};
const TABS = [['profile', 'Profile'], ['log', 'Log'], ['body', 'Body'], ['lifts', 'Progress'], ['settings', 'Settings']];

function viewModal() {
  if (!modal) return '';
  if (modal.type === 'result') {
    const forms = modal.forms.map((id) => formById[id]);
    return `<div class="scrim" data-act="close-modal"><div class="sheet" role="dialog" aria-modal="true" aria-label="Session logged" data-stop>
      <div><div class="label">Session logged</div><div class="big">+${fmt(modal.gain)}</div></div>
      ${modal.over9000 ? '<div class="unlock" style="--aura:#ffd23f"><div><b>It’s over 9000!</b><span class="muted small">Your power level just crossed 9,000.</span></div></div>' : ''}
      ${modal.prs.map((p) => `<div class="row between"><span>PR · ${esc(exById[p.id]?.name || p.id)}</span><span class="num">${kg(p.prev)} → ${kg(p.weight)} kg <span style="color:var(--good)">+${fmt(p.bonus)}</span></span></div>`).join('')}
      ${modal.mult > 1.005 ? `<p class="muted small">Streak and strength bonuses are included (×${modal.mult.toFixed(2)}).</p>` : ''}
      ${forms.map((f) => `<div class="unlock" style="--aura:${f.aura};--aura2:${f.aura2}">${badgeSVG(f, 'earned', 'u-' + f.id)}<div><span class="label">New form unlocked</span><b>${esc(f.name)}</b></div></div>`).join('')}
      <button class="btn" data-act="close-modal">${forms.length ? 'See my profile' : 'Done'}</button>
    </div></div>`;
  }
  if (modal.type === 'exercise') {
    const x = modal;
    const lv = x.levels;
    const paint = (id) => (lv[id] ? { fill: ['', '#ff8a1f', '#ffb347', '#6b7bb8'][lv[id]], opacity: 1 } : null);
    const groups = MUSCLE_GROUPS.map(([g, ids]) => `<div class="mg"><div class="label">${g}</div><div class="tags">${ids.map((id) => {
      const l = lv[id] || 0;
      return `<button class="mchip l${l}" data-act="mchip" data-mc="${id}" aria-label="${MUSCLES[id]}: ${l ? LEVEL_NAMES[l] : 'not used'}">${MUSCLES[id]}${l ? `<em>${LEVEL_NAMES[l]}</em>` : ''}</button>`;
    }).join('')}</div></div>`).join('');
    return `<div class="scrim" data-act="close-modal"><div class="sheet" role="dialog" aria-modal="true" aria-label="${x.id ? 'Edit' : 'Add'} exercise" data-stop>
      <div class="card-head"><h2>${x.id ? 'Edit exercise' : 'New exercise'}</h2><button class="linkbtn" data-act="close-modal">Cancel</button></div>
      <div class="field"><label for="xf-name">Name</label><input id="xf-name" type="text" value="${esc(x.name)}" data-xf="name" placeholder="e.g. Incline dumbbell press" autocomplete="off"></div>
      <div class="ai-box">
        ${getKey() ? '' : `<div class="field"><label for="xf-key">Gemini API key</label><input id="xf-key" type="password" autocomplete="off" placeholder="Paste your key to enable AI lookup" data-aikey></div>`}
        <button class="btn ghost" data-act="xf-ai" ${x.aiBusy || !x.name.trim() ? 'disabled' : ''}>${x.aiBusy ? 'Researching…' : 'Research muscles with AI'}</button>
        ${x.aiNote ? `<p class="small ai-note">${esc(x.aiNote)}</p>` : '<p class="muted small">Type the name, then tap this to fill in the muscles, per-arm and weight step. You can change anything it picks.</p>'}
      </div>
      <div class="field"><label>Weight is</label><div class="seg"><button data-act="xf-arm" data-v="0" aria-pressed="${!x.perArm}">Total</button><button data-act="xf-arm" data-v="1" aria-pressed="${x.perArm}">Per arm</button></div></div>
      <div class="field"><label>Weight steps (kg)</label><div class="seg">${[1, 2, 2.5, 5].map((v) => `<button data-act="xf-step" data-v="${v}" aria-pressed="${x.step === v}">${v}</button>`).join('')}</div></div>
      ${x.id ? '' : `<div class="field"><label for="xf-start">Starting weight (kg)</label><input id="xf-start" type="number" inputmode="decimal" min="0" step="any" value="${esc(x.start)}" data-xf="start"></div>`}
      <div><div class="label" style="margin-bottom:6px">Muscles worked</div><p class="muted small">Tap a muscle to cycle: Primary, Secondary, Tertiary, off. Primary counts fully, secondary half, tertiary a quarter.</p></div>
      <div class="bodies mini-bodies"><figure>${bodySVG('front', paint)}</figure><figure>${bodySVG('back', paint)}</figure></div>
      ${groups}
      <button class="btn" data-act="xf-save">${x.id ? 'Save changes' : 'Add exercise'}</button>
    </div></div>`;
  }
  return '';
}

function render() {
  const y = window.scrollY;
  const sheetTop = document.querySelector('.sheet')?.scrollTop || 0;
  if (!S.user) {
    $app.innerHTML = `<div class="app">${viewSetup()}</div>`;
    return;
  }
  const body = { profile: viewProfile, log: viewLog, body: viewBody, lifts: viewLifts, settings: viewSettings }[tab]();
  const nav = TABS.map(([id, label]) => `<button data-act="tab" data-tab="${id}" ${tab === id ? 'aria-current="page"' : ''}><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[id]}</svg>${label}</button>`).join('');
  $app.innerHTML = `<div class="app" style="--aura:${C.shown.aura};--aura2:${C.shown.aura2}">
    <div class="topbar"><h1>Power Level</h1><span class="who">${esc(S.user.name)}${DEMO ? ' · demo' : ''}</span></div>
    ${body}
  </div>
  <nav class="nav" aria-label="Main"><div class="in">${nav}</div></nav>
  ${viewModal()}
  ${toastMsg ? `<div class="toast" role="status">${esc(toastMsg)}</div>` : ''}`;
  if (selMuscle) document.querySelectorAll(`[data-m="${selMuscle}"]`).forEach((g) => g.classList.add('sel'));
  window.scrollTo(0, y);
  const sh = document.querySelector('.sheet');
  if (sh && sheetTop && modal?.type === 'exercise') sh.scrollTop = sheetTop;
}

// ---------- actions ----------
async function setMode(mode) {
  const today = localDate();
  const open = S.holds.find((h) => !h.end);
  if (open) {
    if (open.start >= today) S.holds = S.holds.filter((h) => h !== open);
    else open.end = fromDay(toDay(today) - 1);
  }
  if (mode !== 'training') S.holds.push({ id: uid(), type: mode, start: today, end: null });
  recompute(); await persist(); render();
}

async function finishSession() {
  const s = draftSession();
  s.id = uid();
  const before = C;
  S.sessions.push(s);
  recompute();
  await persist();
  const r = C.sessionResults[s.id];
  modal = {
    type: 'result', gain: r.gain, prs: r.prs, mult: r.mult,
    forms: C.unlocks.filter((u) => !before.earned[u.formId]).map((u) => u.formId),
    over9000: before.power < OVER_9000 && C.power >= OVER_9000,
  };
  draft = null;
  render();
}

async function runAi() {
  const x = modal;
  if (!getKey()) { toast('Paste your Gemini API key first'); render(); return; }
  x.aiBusy = true; x.aiNote = ''; render();
  try {
    const r = await lookupExercise(x.name);
    if (modal !== x) return;
    x.levels = r.levels; x.perArm = r.perArm; x.step = r.step;
    x.aiNote = `AI: ${r.note ? r.note + ' ' : ''}${levelSummary(r.levels)}.`;
  } catch (e) { if (modal === x) { x.aiNote = ''; toast(e.message); } }
  if (modal === x) { x.aiBusy = false; render(); }
  return modal === x && Object.keys(x.levels).length > 0;
}

async function saveExercise() {
  const x = modal;
  const name = x.name.trim();
  if (!name) { toast('Give the exercise a name'); render(); return; }
  if (!Object.keys(x.levels).length && getKey()) { if (!(await runAi())) return; }
  if (!Object.keys(x.levels).length) { toast('Pick at least one muscle, or add a Gemini key'); render(); return; }
  if (x.id) {
    const c = S.customExercises.find((e) => e.id === x.id);
    Object.assign(c, { name, perArm: x.perArm, step: x.step, levels: x.levels });
  } else {
    const start = parseFloat(x.start);
    if (!(start > 0)) { toast('Enter a starting weight'); render(); return; }
    const id = 'x-' + uid().replace(/-/g, '').slice(0, 8);
    S.customExercises.push({ id, name, perArm: x.perArm, step: x.step, archived: false, levels: x.levels });
    S.user.startLifts[id] = start;
    if (draft) draft.items[id] = { on: tab === 'log', groups: [{ weight: start, sets: 3, reps: 8 }] };
  }
  modal = null;
  recompute(); await persist(); toast(x.id ? 'Exercise updated' : `${name} added`); render();
}

function download(name, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
}

document.addEventListener('click', async (ev) => {
  const t = ev.target;
  if (t.closest('[data-stop]') && !t.closest('[data-act]')) return;
  const ms = t.closest('[data-ms]');
  if (ms) { chartSel = { form: ms.dataset.ms }; render(); return; }
  const hit = t.closest('[data-chart]');
  if (hit) {
    const svg = hit.ownerSVGElement, r = svg.getBoundingClientRect(), d = svg.dataset;
    const vx = ((ev.clientX - r.left) / r.width) * +d.w;
    const day = Math.round(+d.x0 + ((vx - +d.ml) / +d.pw) * (+d.x1 - +d.x0));
    if (hit.dataset.chart === 'pc') chartSel = { day }; else liftSelPt = day;
    render(); return;
  }
  const m = t.closest('[data-m]');
  if (m && tab === 'body') { selMuscle = m.dataset.m; render(); return; }
  const el = t.closest('[data-act]');
  if (!el) return;
  const a = el.dataset.act, id = el.dataset.ex;
  switch (a) {
    case 'tab': tab = el.dataset.tab; confirmDel = null; confirmReset = false; window.scrollTo(0, 0); render(); break;
    case 'setup-go': return startApp();
    case 'toggle': draft.items[id].on = !draft.items[id].on; render(); break;
    case 'gw-': case 'gw+': {
      const g = draft.items[id].groups[+el.dataset.g], st = exById[id].step;
      g.weight = Math.max(0, +(g.weight + (a === 'gw+' ? st : -st)).toFixed(2)); render(); break;
    }
    case 'gs-': case 'gs+': {
      const g = draft.items[id].groups[+el.dataset.g];
      g.sets = Math.min(12, Math.max(1, g.sets + (a === 'gs+' ? 1 : -1))); render(); break;
    }
    case 'gr-': case 'gr+': {
      const g = draft.items[id].groups[+el.dataset.g];
      g.reps = Math.min(50, Math.max(1, g.reps + (a === 'gr+' ? 1 : -1))); render(); break;
    }
    case 'gadd': {
      const gs = draft.items[id].groups, last = gs[gs.length - 1];
      gs.push({ weight: +(last.weight + exById[id].step).toFixed(2), sets: 1, reps: last.reps }); render(); break;
    }
    case 'gdel': { const gs = draft.items[id].groups; if (gs.length > 1) gs.splice(+el.dataset.g, 1); render(); break; }
    case 'ptab': progTab = el.dataset.v; window.scrollTo(0, 0); render(); break;
    case 'range': chartRange = el.dataset.v; chartSel = null; render(); break;
    case 'mile': chartSel = { form: el.dataset.form }; window.scrollTo(0, 0); render(); break;
    case 'ex-new': modal = { type: 'exercise', id: null, name: '', perArm: false, step: 2.5, start: '', levels: {} }; render(); break;
    case 'ex-edit': {
      const c = S.customExercises.find((x) => x.id === el.dataset.id);
      if (c) { modal = { type: 'exercise', id: c.id, name: c.name, perArm: !!c.perArm, step: c.step || 2.5, start: '', levels: { ...c.levels } }; render(); }
      break;
    }
    case 'ex-hide': {
      const c = S.customExercises.find((x) => x.id === el.dataset.id);
      if (c) { c.archived = !c.archived; if (draft) delete draft.items[c.id]; recompute(); await persist(); render(); }
      break;
    }
    case 'xf-arm': modal.perArm = el.dataset.v === '1'; render(); break;
    case 'xf-step': modal.step = +el.dataset.v; render(); break;
    case 'mchip': { const k = el.dataset.mc; const n = ((modal.levels[k] || 0) + 1) % 4; if (n) modal.levels[k] = n; else delete modal.levels[k]; render(); break; }
    case 'xf-ai': await runAi(); break;
    case 'xf-save': await saveExercise(); break;
    case 'ai-clear': setKey(''); toast('API key removed from this phone'); render(); break;
    case 'type': draft.type = el.dataset.type; render(); break;
    case 'finish': await finishSession(); break;
    case 'close-modal': {
      if (modal?.type === 'exercise' && ev.target.closest('.sheet') && !ev.target.closest('button')) break; const toProfile = modal?.forms?.length; modal = null; if (toProfile) tab = 'profile'; render(); break; }
    case 'mode': await setMode(el.dataset.mode); break;
    case 'bmode': bodyMode = el.dataset.mode; render(); break;
    case 'pick-form': {
      const f = formById[el.dataset.form];
      if (C.accessible[f.id]) { S.settings.avatarForm = f.id; recompute(); await persist(); toast(`Avatar: ${f.name}`); }
      else if (C.earned[f.id]) toast(`Dormant. Get back above ${fmt(f.power * TUNING.dormantRatio)} power to use it.`);
      else toast(`Locked. Needs ${fmt(f.power)} power and the lift targets.`);
      render(); break;
    }
    case 'del':
      if (confirmDel === el.dataset.id) { S.sessions = S.sessions.filter((s) => s.id !== el.dataset.id); confirmDel = null; recompute(); await persist(); }
      else confirmDel = el.dataset.id;
      render(); break;
    case 'wk-': S.settings.weeklyTarget = Math.max(1, S.settings.weeklyTarget - 1); recompute(); await persist(); render(); break;
    case 'wk+': S.settings.weeklyTarget = Math.min(7, S.settings.weeklyTarget + 1); recompute(); await persist(); render(); break;
    case 'export': download(`power-level-${localDate()}.json`, store.exportJson(S)); toast('Backup downloaded'); render(); break;
    case 'reset':
      if (confirmReset) { await store.clear(); S = emptyState(); C = null; draft = null; confirmReset = false; setupVals = null; tab = 'profile'; }
      else confirmReset = true;
      render(); break;
  }
});

document.addEventListener('change', async (ev) => {
  const t = ev.target;
  if (t.matches('[data-w]')) {
    const v = parseFloat(t.value), g = draft.items[t.dataset.w].groups[+t.dataset.g];
    g.weight = Number.isFinite(v) && v >= 0 ? v : g.weight;
    render();
  } else if (t.matches('[data-aikey]')) {
    if (t.value.trim()) { setKey(t.value); t.value = ''; toast('Key saved on this phone'); }
    render();
  } else if (t.matches('[data-aimodel]')) { setModel(t.value.trim() || DEFAULT_MODEL); toast('Model saved'); render();
  } else if (t.matches('[data-lift]')) { liftSel = t.value; liftSelPt = null; render();
  } else if (t.matches('[data-date]')) {
    if (t.value && t.value <= localDate()) draft.date = t.value;
    render();
  } else if (t.matches('[data-setup]')) { setupVals.start[t.dataset.setup] = t.value;
  } else if (t.matches('[data-setup-name]')) { setupVals.name = t.value;
  } else if (t.matches('[data-setup-bw]')) { setupVals.bodyweight = t.value;
  } else if (t.matches('[data-start]')) {
    const v = parseFloat(t.value);
    if (v > 0) { S.user.startLifts[t.dataset.start] = v; recompute(); await persist(); toast('Starting weight updated'); }
    render();
  } else if (t.matches('[data-name]')) {
    S.user.name = t.value.trim() || S.user.name; await persist(); render();
  } else if (t.matches('[data-import]')) {
    const file = t.files?.[0];
    if (!file) return;
    try {
      S = store.importJson(await file.text()); S.customExercises ||= [];
      recompute(); await persist(); draft = null; toast('Backup restored');
    } catch (e) { toast('That file is not a Power Level backup.'); }
    render();
  }
});

document.addEventListener('input', (ev) => {
  const t = ev.target;
  if (modal?.type === 'exercise' && t.matches('[data-xf]')) modal[t.dataset.xf] = t.value;
});

async function startApp() {
  const start = {};
  for (const e of EXERCISES) {
    const v = parseFloat(setupVals.start[e.id]);
    if (!(v > 0)) { toast(`Enter a starting weight for ${e.name}`); render(); return; }
    start[e.id] = v;
  }
  S = { ...emptyState(), user: {
    id: currentUserId(), name: setupVals.name.trim() || 'Fighter',
    bodyweight: parseFloat(setupVals.bodyweight) || null, startLifts: start,
    createdAt: new Date().toISOString(),
  } };
  S.user.createdAt = localDate() + 'T' + new Date().toTimeString().slice(0, 8);
  recompute(); await persist(); render();
}

boot();

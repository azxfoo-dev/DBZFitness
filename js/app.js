import { TUNING, EXERCISES, MUSCLES, FORMS, OVER_9000 } from './config.js';
import { computeState, previewGain, muscleLoad, localDate, toDay, fromDay, prNeeded, requiredWeight } from './engine.js';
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

// ---------- helpers ----------
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = (n) => Math.round(n).toLocaleString('en-AU');
const kg = (n) => String(Math.round(n * 100) / 100);
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const exById = Object.fromEntries(EXERCISES.map((e) => [e.id, e]));
const formById = Object.fromEntries(FORMS.map((f) => [f.id, f]));
const input = () => ({ user: S.user, sessions: S.sessions, holds: S.holds, today: localDate(), settings: S.settings });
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
  const nx = C.next;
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

  const nextBlock = nx ? `
    <section class="card" style="--aura:${nx.form.aura};--aura2:${nx.form.aura2}">
      <div class="next-head">
        ${badgeSVG(nx.form, 'locked', 'nx')}
        <div class="grow">
          <div class="label">Next form</div>
          <h2>${esc(nx.form.name)}</h2>
        </div>
      </div>
      <div class="row between small"><span class="muted">Power</span><span class="num">${fmt(C.power)} / ${fmt(nx.powerNeed)}</span></div>
      <div class="bar ${nx.powerMet ? 'ok' : ''}" style="margin:6px 0 10px"><i style="width:${Math.round(nx.powerPct * 100)}%"></i></div>
      <div class="row between small"><span class="muted">Lifts at target</span><span class="num">${nx.liftsMet} / ${nx.lifts.length}</span></div>
      <div class="bar ${nx.liftsMet === nx.lifts.length ? 'ok' : ''}" style="margin:6px 0 0"><i style="width:${nx.lifts.length ? Math.round((nx.liftsMet / nx.lifts.length) * 100) : 100}%"></i></div>
      <details>
        <summary>Lift targets</summary>
        <div class="lifts">${nx.lifts.map((l) => `
          <div class="lift ${l.met ? 'met' : ''}">
            <span>${esc(l.name)}</span><span class="v">${kg(l.have)} / ${kg(l.need)} kg ${l.met ? '✓' : ''}</span>
            <div class="bar slim ${l.met ? 'ok' : ''}"><i style="width:${Math.min(100, Math.round((l.have / l.need) * 100))}%"></i></div>
          </div>`).join('')}</div>
      </details>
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

function newDraft() {
  const items = {};
  for (const e of EXERCISES) items[e.id] = { on: false, weight: C.lastLogged[e.id] ?? S.user.startLifts[e.id] ?? 0, sets: 3 };
  return { date: localDate(), type: 'gym', items };
}

function draftSession() {
  const d = draft;
  const exercises = d.type === 'home' ? [] : EXERCISES.filter((e) => d.items[e.id].on)
    .map((e) => ({ id: e.id, weight: d.items[e.id].weight, sets: d.items[e.id].sets }));
  const today = localDate();
  return { id: 'draft', date: d.date, type: d.type, exercises,
    loggedAt: d.date === today ? new Date().toISOString() : d.date + 'T12:00:00' };
}

function viewLog() {
  draft ??= newDraft();
  const d = draft;
  const sess = draftSession();
  const count = sess.exercises.length;
  const ready = d.type === 'home' || count > 0;
  const pv = ready ? previewGain(input(), sess) : null;

  const cards = d.type === 'home' ? `
    <div class="card empty">Home or travel workout: push-ups, bands, anything. It resets your decay clock and earns a smaller amount of power.</div>` :
    EXERCISES.map((e) => {
      const it = d.items[e.id];
      const base = C.prBase[e.id] ?? S.user.startLifts[e.id];
      const isPR = it.on && base && it.weight >= prNeeded(base) - 1e-9;
      return `<div class="ex ${it.on ? 'on' : ''}">
        <button class="ex-top" data-act="toggle" data-ex="${e.id}" aria-pressed="${it.on}">
          <span class="tick"></span>
          <span class="grow"><div class="ex-name">${esc(e.name)}</div><div class="ex-sub">${esc(musclesOf(e))}</div></span>
          ${isPR ? '<span class="pr-tag">NEW PR</span>' : `<span class="small muted num">${kg(it.weight)} kg</span>`}
        </button>
        ${it.on ? `<div class="ex-ctl">
          <div class="stepper">
            <button data-act="wminus" data-ex="${e.id}" aria-label="Less weight">−</button>
            <input type="number" inputmode="decimal" step="any" min="0" value="${kg(it.weight)}" data-w="${e.id}" aria-label="${esc(e.name)} weight in kg">
            <button data-act="wplus" data-ex="${e.id}" aria-label="More weight">+</button>
          </div>
          <div class="unit">${e.perArm ? 'kg<br>per arm' : 'kg'}</div>
          <button class="sets-btn" data-act="sets" data-ex="${e.id}" aria-label="Sets, tap to change">${it.sets} sets</button>
        </div>` : ''}
      </div>`;
    }).join('');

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

function viewLifts() {
  const nx = C.next;
  const need = nx ? Object.fromEntries(nx.lifts.map((l) => [l.id, l])) : {};
  const rows = EXERCISES.map((e) => {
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

  return `<div class="view">
    <div class="card"><div class="card-head"><h2>Lifts</h2><span class="label">Best logged</span></div>${rows}</div>
    <div class="card"><div class="card-head"><h2>Sessions</h2><span class="label">${S.sessions.length} total</span></div>
      <div class="hist">${hist || '<div class="empty">No sessions yet.</div>'}</div></div>
  </div>`;
}

function viewSettings() {
  const rows = EXERCISES.map((e) => `<div class="wrow">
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
  lifts: '<path d="M5 20V10M12 20V4M19 20v-7"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
};
const TABS = [['profile', 'Profile'], ['log', 'Log'], ['body', 'Body'], ['lifts', 'Lifts'], ['settings', 'Settings']];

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
  return '';
}

function render() {
  const y = window.scrollY;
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
  for (const e of EXERCISES) if (draft.items[e.id].on) draft.items[e.id].on = false;
  draft = null;
  render();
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
  const m = t.closest('[data-m]');
  if (m && tab === 'body') { selMuscle = m.dataset.m; render(); return; }
  const el = t.closest('[data-act]');
  if (!el) return;
  const a = el.dataset.act, id = el.dataset.ex;
  switch (a) {
    case 'tab': tab = el.dataset.tab; confirmDel = null; confirmReset = false; window.scrollTo(0, 0); render(); break;
    case 'setup-go': return startApp();
    case 'toggle': draft.items[id].on = !draft.items[id].on; render(); break;
    case 'wminus': { const it = draft.items[id]; it.weight = Math.max(0, +(it.weight - exById[id].step).toFixed(2)); render(); break; }
    case 'wplus': { const it = draft.items[id]; it.weight = +(it.weight + exById[id].step).toFixed(2); render(); break; }
    case 'sets': { const it = draft.items[id]; it.sets = it.sets >= 6 ? 1 : it.sets + 1; render(); break; }
    case 'type': draft.type = el.dataset.type; render(); break;
    case 'finish': await finishSession(); break;
    case 'close-modal': { const toProfile = modal?.forms?.length; modal = null; if (toProfile) tab = 'profile'; render(); break; }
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
    const v = parseFloat(t.value);
    draft.items[t.dataset.w].weight = Number.isFinite(v) && v >= 0 ? v : draft.items[t.dataset.w].weight;
    render();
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
      S = store.importJson(await file.text());
      recompute(); await persist(); draft = null; toast('Backup restored');
    } catch (e) { toast('That file is not a Power Level backup.'); }
    render();
  }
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

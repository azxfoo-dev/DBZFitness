// The power engine. Pure functions, no DOM, no storage. Power is never stored:
// it is replayed from your logs every time, so you can retune TUNING in
// config.js and nothing in your history is lost.

import { TUNING, EXERCISES, FORMS } from './config.js';

const MS_DAY = 86400000;

export const toDay = (s) => Math.floor(Date.parse(s + 'T00:00:00Z') / MS_DAY);
export const fromDay = (n) => new Date(n * MS_DAY).toISOString().slice(0, 10);
const weekdayMon0 = (d) => (d + 3) % 7;        // epoch day 0 was a Thursday
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/** Local calendar date as YYYY-MM-DD (not UTC). */
export function localDate(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function requiredWeight(startLift, factor, step) {
  if (!startLift) return 0;
  const raw = startLift * factor;
  return Math.ceil(raw / step - 1e-9) * step;
}

/** The weight you must reach to count as a PR on top of the last PR weight. */
export function prNeeded(base, T = TUNING) {
  return base + Math.max(T.prMinKg, base * T.prMinPct);
}

function formLifts(form, exercises) {
  if (form.lifts === 'all') return exercises.map((e) => e.id);
  return form.lifts || [];
}

/**
 * Replay everything up to `today` and return the full picture.
 * input: { user:{createdAt,startLifts}, sessions, holds, today, settings }
 */
export function computeState(input, opts = {}) {
  const T = opts.tuning || TUNING;
  const exercises = opts.exercises || EXERCISES;
  const forms = opts.forms || FORMS;
  const byEx = Object.fromEntries(exercises.map((e) => [e.id, e]));
  const { user, today } = input;
  const startLifts = user.startLifts || {};
  const weeklyTarget = input.settings?.weeklyTarget || T.weeklyTarget;
  const lastDay = toDay(today);

  const sessions = [...(input.sessions || [])]
    .filter((s) => toDay(s.date) <= lastDay)
    .sort((a, b) => (a.date === b.date ? (a.loggedAt || '').localeCompare(b.loggedAt || '') : a.date < b.date ? -1 : 1));
  const holds = input.holds || [];

  const created = user.createdAt ? toDay(user.createdAt.slice(0, 10)) : lastDay;
  const firstDay = Math.min(created, sessions.length ? toDay(sessions[0].date) : created);

  const byDay = new Map();
  for (const s of sessions) {
    const d = toDay(s.date);
    if (!byDay.has(d)) byDay.set(d, []);
    byDay.get(d).push(s);
  }

  const modeOn = (d) => {
    let mode = 'training';
    for (const h of holds) {
      const a = toDay(h.start);
      const b = h.end ? toDay(h.end) : lastDay;
      if (d >= a && d <= b) {
        if (h.type === 'hold') return 'hold';
        mode = 'travel';
      }
    }
    return mode;
  };

  // replay state
  let power = 0, peak = 0, idle = 0, streak = 0, crossed9000 = null;
  const prBase = { ...startLifts };
  const maxLogged = { ...startLifts };
  const lastLogged = {};
  const prCount = {};
  const earned = { base: fromDay(firstDay) };   // formId -> 'YYYY-MM-DD'
  const unlocks = [];             // { formId, date }
  const sessionResults = {};
  const timeline = [];            // { day, power }
  let weekTrain = 0, weekHold = 0, weekStart = firstDay - weekdayMon0(firstDay);
  let lastDecay = 0;

  const meets = (form) => {
    const need = formLifts(form, exercises).map((id) => {
      const ex = byEx[id];
      const req = requiredWeight(startLifts[id], form.liftFactor, ex.step);
      const have = maxLogged[id] ?? startLifts[id] ?? 0;
      return { id, name: ex.name, need: req, have, met: have + 1e-9 >= req };
    });
    return { lifts: need, ok: need.every((l) => l.met) };
  };

  for (let d = firstDay; d <= lastDay; d++) {
    if (weekdayMon0(d) === 0 && d > firstDay) {
      // close the previous week
      const partial = weekStart < firstDay;
      if (!partial) {
        if (weekHold >= 3) { /* neutral */ }
        else if (weekTrain >= weeklyTarget) streak += 1;
        else streak = 0;
      }
      weekStart = d; weekTrain = 0; weekHold = 0;
    }
    const mode = modeOn(d);
    if (mode === 'hold') weekHold += 1;
    const todays = byDay.get(d);
    lastDecay = 0;
    if (todays) {
      weekTrain += 1;
      for (const s of todays) {
        // Stronger lifts make every session worth more; a plateau stalls it.
        const ratios = exercises.filter((e) => startLifts[e.id] > 0)
          .map((e) => Math.max(1, (maxLogged[e.id] ?? startLifts[e.id]) / startLifts[e.id]));
        const strength = ratios.length ? Math.pow(ratios.reduce((a, b) => a + b, 0) / ratios.length, T.strengthExp) : 1;
        const mult = (1 + Math.min(T.streakCap, T.streakStep * streak)) * strength;
        let gain = 0;
        const prs = [];
        if (s.type === 'home') {
          gain = T.homeGain;
        } else {
          gain = T.sessionBase;
          for (const e of s.exercises || []) {
            const def = byEx[e.id];
            if (!def || !(e.weight > 0)) continue;
            const sets = clamp(e.sets ?? 3, 1, 10);
            gain += T.exercisePower * clamp(sets / 3, 0.5, 1.5);
            const base = prBase[e.id] ?? e.weight;
            if (prBase[e.id] === undefined) {
              prBase[e.id] = e.weight;            // first ever number: baseline, no PR
            } else {
              const jump = Math.max(T.prMinKg, base * T.prMinPct);
              if (e.weight >= base + jump - 1e-9) {
                const pct = ((e.weight - base) / base) * 100;
                const n = prCount[e.id] || 0;
                const fade = Math.max(T.prFloor, 1 / (1 + T.prFade * n));
                const bonus = (T.prBase + T.prPerPct * Math.min(T.prPctCap, pct)) * fade;
                gain += bonus;
                prs.push({ id: e.id, weight: e.weight, prev: base, bonus: bonus * mult });
                prBase[e.id] = e.weight;
                prCount[e.id] = n + 1;
              }
            }
            maxLogged[e.id] = Math.max(maxLogged[e.id] ?? 0, e.weight);
            lastLogged[e.id] = e.weight;
          }
        }
        gain *= mult;
        power += gain;
        sessionResults[s.id] = { gain, prs, mult, powerAfter: power, streak, strength };
      }
      idle = 0;
    } else if (mode !== 'hold') {
      idle += 1;
      if (idle > T.graceDays) {
        const k = idle - T.graceDays;
        let rate = T.decayRate / (1 + T.decaySlow * (k - 1));
        if (mode === 'travel') rate *= T.travelFactor;
        lastDecay = power * rate;
        power -= lastDecay;
      }
    }
    if (power > peak) peak = power;
    if (crossed9000 === null && power >= 9000) crossed9000 = fromDay(d);

    // unlocks, in order
    for (let i = 1; i < forms.length; i++) {
      const f = forms[i];
      if (earned[f.id]) continue;
      if (!earned[forms[i - 1].id]) break;
      if (power >= f.power && meets(f).ok) {
        earned[f.id] = fromDay(d);
        unlocks.push({ formId: f.id, date: fromDay(d) });
      } else break;
    }
    timeline.push({ day: d, power });
  }

  const accessible = {};
  for (const f of forms) {
    accessible[f.id] = !!earned[f.id] && (f.id === 'base' || power >= f.power * T.dormantRatio);
  }
  let top = forms[0];
  for (const f of forms) if (accessible[f.id]) top = f;
  const wanted = input.settings?.avatarForm;
  const shown = wanted && accessible[wanted] ? forms.find((f) => f.id === wanted) : top;

  const nextForm = forms.find((f) => !earned[f.id]) || null;
  let next = null;
  if (nextForm) {
    const prev = forms[forms.indexOf(nextForm) - 1];
    const m = meets(nextForm);
    const from = prev ? prev.power : 0;
    next = {
      form: nextForm,
      powerNeed: nextForm.power,
      powerPct: clamp((power - from) / (nextForm.power - from), 0, 1),
      lifts: m.lifts,
      liftsMet: m.lifts.filter((l) => l.met).length,
      powerMet: power >= nextForm.power,
    };
  }

  const mode = modeOn(lastDay);
  const decaying = mode !== 'hold' && idle > T.graceDays;
  return {
    power, peak, idle, streak, mode, decaying,
    decayToday: lastDecay,
    graceLeft: Math.max(0, T.graceDays - idle),
    earned, accessible, top, shown, next, unlocks, crossed9000,
    maxLogged, lastLogged, prBase, prCount, sessionResults, timeline, forms,
  };
}

/** What would this draft session be worth right now? */
export function previewGain(input, draft, opts) {
  const withDraft = { ...input, sessions: [...input.sessions, draft] };
  const s = computeState(withDraft, opts);
  const before = computeState(input, opts);
  const r = s.sessionResults[draft.id];
  return {
    gain: r ? r.gain : 0,
    prs: r ? r.prs : [],
    newForms: s.unlocks.filter((u) => !before.earned[u.formId]).map((u) => u.formId),
    state: s,
  };
}

/**
 * Muscle load for the chart.
 * heat: weighted sets per muscle in the last N days, 0..1 against the busiest muscle.
 * glow: 0..1 for muscles worked within the last few hours (today's sessions only).
 */
export function muscleLoad(sessions, now = new Date(), opts = {}) {
  const T = opts.tuning || TUNING;
  const exercises = opts.exercises || EXERCISES;
  const byEx = Object.fromEntries(exercises.map((e) => [e.id, e]));
  const today = toDay(localDate(now));
  const volume = {};
  const glow = {};
  const lastWorked = {};
  for (const s of sessions) {
    if (s.type === 'home') continue;
    const age = today - toDay(s.date);
    if (age < 0 || age >= T.heatDays) continue;
    const hours = s.loggedAt && age === 0 ? (now - new Date(s.loggedAt)) / 3600000 : null;
    for (const e of s.exercises || []) {
      const def = byEx[e.id];
      if (!def) continue;
      const sets = clamp(e.sets ?? 3, 1, 10);
      for (const [m, a] of Object.entries(def.m)) {
        volume[m] = (volume[m] || 0) + sets * a;
        if (!lastWorked[m] || s.date > lastWorked[m]) lastWorked[m] = s.date;
        if (hours !== null && hours >= 0 && hours < T.glowHours) {
          const g = a * (1 - hours / T.glowHours);
          if (g > (glow[m] || 0)) glow[m] = g;
        }
      }
    }
  }
  const max = Math.max(0, ...Object.values(volume));
  const heat = {};
  for (const [m, v] of Object.entries(volume)) heat[m] = max ? v / max : 0;
  return { volume, heat, glow, lastWorked };
}

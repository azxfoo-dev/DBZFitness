// The power engine. Pure functions, no DOM, no storage. Power is never stored:
// it is replayed from your logs every time, so you can retune TUNING in
// config.js and nothing in your history is lost.

import { TUNING, EXERCISES, FORMS, buildCustom } from './config.js';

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

/** Built-in exercises plus your own. */
export function allExercises(customs = []) {
  return [...EXERCISES, ...customs.map(buildCustom)];
}

/**
 * One exercise entry, old or new shape. New: { id, groups: [{weight, sets, reps}] }
 * (e.g. 2 sets at 40 and 1 set at 45). Old: { id, weight, sets }.
 */
export function normEx(e) {
  const raw = Array.isArray(e.groups) && e.groups.length ? e.groups : [{ weight: e.weight, sets: e.sets ?? 3, reps: e.reps }];
  const groups = raw
    .map((g) => ({ weight: +g.weight || 0, sets: clamp(Math.round(+g.sets || 1), 1, 20), reps: g.reps ?? null }))
    .filter((g) => g.weight > 0);
  return {
    id: e.id,
    groups,
    top: groups.reduce((m, g) => Math.max(m, g.weight), 0),
    sets: groups.reduce((n, g) => n + g.sets, 0),
  };
}

/** Which lifts a form checks, and the factor each needs. */
export function formReqs(form, exercises) {
  const gates = exercises.filter((x) => !x.custom);
  const ids = form.lifts === 'all' ? gates.map((x) => x.id) : (form.lifts || []);
  return ids.map((id) => ({
    id,
    factor: form.focus?.ids?.includes(id) ? form.focus.factor : form.liftFactor,
  }));
}

/**
 * Replay everything up to `today` and return the full picture.
 * input: { user:{createdAt,startLifts}, sessions, holds, today, settings }
 */
export function computeState(input, opts = {}) {
  const T = opts.tuning || TUNING;
  const exercises = opts.exercises || allExercises(input.customExercises);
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
  const lastGroups = {};
  const prCount = {};
  const earned = { base: fromDay(firstDay) };   // formId -> 'YYYY-MM-DD'
  const unlocks = [];             // { formId, date }
  const sessionResults = {};
  const timeline = [];            // { day, power }
  let weekTrain = 0, weekHold = 0, weekStart = firstDay - weekdayMon0(firstDay);
  let lastDecay = 0;

  const meets = (form) => {
    const need = formReqs(form, exercises).filter((r) => byEx[r.id]).map(({ id, factor }) => {
      const ex = byEx[id];
      const req = requiredWeight(startLifts[id], factor, ex.step);
      const have = maxLogged[id] ?? startLifts[id] ?? 0;
      return { id, name: ex.name, need: req, have, met: have + 1e-9 >= req, focus: !!form.focus?.ids?.includes(id) };
    });
    return { lifts: need, ok: need.every((l) => l.met) };
  };
  const reqOf = (f) => [].concat(f.requires ?? forms[forms.indexOf(f) - 1]?.id ?? []);
  const reqMet = (f) => reqOf(f).some((id) => earned[id]);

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
        const ratios = exercises.filter((e) => !e.custom && startLifts[e.id] > 0)
          .map((e) => Math.max(1, (maxLogged[e.id] ?? startLifts[e.id]) / startLifts[e.id]));
        const strength = ratios.length ? Math.pow(ratios.reduce((a, b) => a + b, 0) / ratios.length, T.strengthExp) : 1;
        const mult = (1 + Math.min(T.streakCap, T.streakStep * streak)) * strength;
        let gain = 0;
        const prs = [];
        if (s.type === 'home') {
          gain = T.homeGain;
        } else {
          gain = T.sessionBase;
          for (const raw of s.exercises || []) {
            const def = byEx[raw.id];
            const e = normEx(raw);
            if (!def || !(e.top > 0)) continue;
            const start = startLifts[e.id];
            for (const g of e.groups) {
              const ratio = start > 0 ? clamp(g.weight / start, T.loadMin, T.loadMax) : 1;
              gain += T.setPower * g.sets * ratio ** T.loadExp;
            }
            const base = prBase[e.id] ?? e.top;
            if (prBase[e.id] === undefined) {
              prBase[e.id] = e.top;               // first ever number: baseline, no PR
            } else {
              const jump = Math.max(T.prMinKg, base * T.prMinPct);
              if (e.top >= base + jump - 1e-9) {
                const pct = ((e.top - base) / base) * 100;
                const n = prCount[e.id] || 0;
                const fade = Math.max(T.prFloor, 1 / (1 + T.prFade * n));
                const bonus = (T.prBase + T.prPerPct * Math.min(T.prPctCap, pct)) * fade;
                gain += bonus;
                prs.push({ id: e.id, weight: e.top, prev: base, bonus: bonus * mult });
                prBase[e.id] = e.top;
                prCount[e.id] = n + 1;
              }
            }
            maxLogged[e.id] = Math.max(maxLogged[e.id] ?? 0, e.top);
            lastLogged[e.id] = e.top;
            lastGroups[e.id] = e.groups;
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

    // unlocks: a form opens once the form it requires is earned, power is high enough and its lifts are met
    for (let changed = true; changed;) {
      changed = false;
      for (const f of forms) {
        if (earned[f.id]) continue;
        if (!reqMet(f)) continue;
        if (power >= f.power && meets(f).ok) {
          earned[f.id] = fromDay(d);
          unlocks.push({ formId: f.id, date: fromDay(d) });
          changed = true;
        }
      }
    }
    timeline.push({ day: d, power });
  }

  const accessible = {};
  for (const f of forms) {
    accessible[f.id] = !!earned[f.id] && (f.id === 'base' || power >= f.power * T.dormantRatio);
  }
  // the form shown by default: the strongest one you can use (latest earned wins a tie)
  let top = forms[0];
  for (const f of forms) {
    if (!accessible[f.id]) continue;
    if (f.power > top.power || (f.power === top.power && (earned[f.id] || '') >= (earned[top.id] || ''))) top = f;
  }
  const wanted = input.settings?.avatarForm;
  const shown = wanted && accessible[wanted] ? forms.find((f) => f.id === wanted) : top;

  // everything you could unlock next (several at once when a path splits)
  const nexts = forms
    .filter((f) => !earned[f.id] && reqMet(f))
    .map((f) => {
      const m = meets(f);
      const from = Math.max(0, ...forms.filter((x) => reqOf(f).includes(x.id)).map((x) => x.power));
      return {
        form: f,
        powerNeed: f.power,
        powerPct: clamp((power - from) / Math.max(1, f.power - from), 0, 1),
        lifts: m.lifts,
        liftsMet: m.lifts.filter((l) => l.met).length,
        powerMet: power >= f.power,
      };
    })
    .sort((a, b) => a.powerNeed - b.powerNeed);
  const next = nexts[0] || null;

  const mode = modeOn(lastDay);
  const decaying = mode !== 'hold' && idle > T.graceDays;
  return {
    power, peak, idle, streak, mode, decaying,
    decayToday: lastDecay,
    graceLeft: Math.max(0, T.graceDays - idle),
    earned, accessible, top, shown, next, nexts, unlocks, crossed9000,
    maxLogged, lastLogged, lastGroups, prBase, prCount, sessionResults, timeline, forms,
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
      const sets = clamp(normEx(e).sets, 1, 12);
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

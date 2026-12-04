// Synthetic training history. Used by tools/simulate.mjs to calibrate pacing and
// by the app's ?demo=1 preview (nothing is saved in demo mode).

import { EXERCISES } from './config.js';
import { fromDay, toDay } from './engine.js';

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The typical lifter: weights follow start * (1 + 0.9 * (1 - e^(-months/10))). */
export const typicalMultiplier = (months) => 1 + 0.9 * (1 - Math.exp(-months / 10));

export function demoStartLifts() {
  // Made-up beginner numbers, only used for demo mode and the pacing simulation.
  const v = { bench: 35, chest_fly: 30, lateral_raise: 5, hammer_curl: 10, tricep_pushdown: 20, shoulder_press: 14,
    chest_row: 12, leg_ext: 40, lat_pulldown: 35, ham_curl: 25, cable_crunch: 25 };
  return Object.fromEntries(EXERCISES.map((e) => [e.id, v[e.id]]));
}

export function generateHistory({
  start, months = 24, seed = 7, startLifts = demoStartLifts(),
  perWeek = 3.5, missWeek = 0.06, skipSession = 0.1, exercisesPerSession = [6, 9],
} = {}) {
  const r = rng(seed);
  const d0 = toDay(start);
  const days = Math.round(months * 30.44);
  const sessions = [];
  const plan = [0, 2, 4, 5];           // Mon Wed Fri + Sat (every other week)
  let n = 0;
  for (let d = d0; d < d0 + days; d++) {
    const dow = (d + 3) % 7;
    const week = Math.floor((d - d0) / 7);
    const weekMissed = rng(seed * 1000 + week)() < missWeek;
    if (weekMissed) continue;
    const slots = perWeek >= 4 ? plan : (week % 2 ? plan.slice(0, 3) : plan);
    if (!slots.includes(dow)) continue;
    if (r() < skipSession) continue;
    const t = (d - d0) / 30.44;
    const k = [...EXERCISES].sort(() => r() - 0.5);
    const count = exercisesPerSession[0] + Math.floor(r() * (exercisesPerSession[1] - exercisesPerSession[0] + 1));
    const chosen = k.slice(0, count);
    const exs = chosen.map((e) => {
      const s0 = startLifts[e.id];
      const target = s0 * typicalMultiplier(t);
      const steps = Math.floor((target - s0) / e.step + 1e-9);
      return { id: e.id, weight: +(s0 + Math.max(0, steps) * e.step).toFixed(2), sets: 3 };
    });
    const day = fromDay(d);
    sessions.push({ id: `demo-${n++}`, date: day, loggedAt: `${day}T18:00:00`, type: 'gym', exercises: exs });
  }
  return sessions;
}

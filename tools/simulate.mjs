// Simulates typical lifters and prints suggested form thresholds.
// Usage: node tools/simulate.mjs [months] [seeds]
import { computeState, fromDay, toDay } from '../js/engine.js';
import { generateHistory, demoStartLifts, typicalMultiplier } from '../js/demo.js';
import { FORMS } from '../js/config.js';

const months = Number(process.argv[2] || 26);
const nSeeds = Number(process.argv[3] || 12);
const start = '2026-12-07';
const startLifts = demoStartLifts();
const targets = [0.25, 1.0, 2.0, 3.2, 4.6, 6.2, 8.0, 10.0, 12.3, 14.8, 17.3, 19.8, 22.3];
const ladder = FORMS.slice(1).filter((f) => !f.alt);   // the main ladder; side paths share the Ultra Instinct power level
const end = fromDay(toDay(start) + Math.round(months * 30.44));

const runs = [];
for (let seed = 1; seed <= nSeeds; seed++) {
  const sessions = generateHistory({ start, months, seed });
  runs.push(computeState({ user: { createdAt: start, startLifts }, sessions, holds: [], today: end, settings: {} }));
}
console.log(`${nSeeds} simulated lifters, ~3.5 sessions/week, ${months} months\n`);
console.log('form'.padEnd(26), 'target', 'mean power', 'min', 'max', ' suggested(x0.9)  liftFactor  earned (month, mean/min/max)');
ladder.forEach((f, i) => {
  const m = targets[i];
  const day = toDay(start) + Math.round(m * 30.44);
  const ps = runs.map((r) => r.timeline.find((t) => t.day === day).power);
  const mean = ps.reduce((a, b) => a + b, 0) / ps.length;
  const sug = Math.round((mean * 0.9) / 5000) * 5000;
  const lf = Math.round(typicalMultiplier(m) * 0.88 * 20) / 20;
  const em = runs.map((r) => (r.earned[f.id] ? (toDay(r.earned[f.id]) - toDay(start)) / 30.44 : null)).filter((x) => x !== null);
  const emStr = em.length ? `${(em.reduce((a, b) => a + b, 0) / em.length).toFixed(1)} / ${Math.min(...em).toFixed(1)} / ${Math.max(...em).toFixed(1)} (${em.length}/${nSeeds})` : `none (0/${nSeeds})`;
  console.log(f.name.padEnd(26), String(m).padStart(6), String(Math.round(mean)).padStart(10), String(Math.round(Math.min(...ps))).padStart(8), String(Math.round(Math.max(...ps))).padStart(8), String(sug).padStart(12), lf.toFixed(2).padStart(10), '  ', emStr);
});

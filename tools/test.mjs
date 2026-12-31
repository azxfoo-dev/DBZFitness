import assert from 'node:assert/strict';
import { computeState, previewGain, muscleLoad, requiredWeight, toDay, fromDay, allExercises, formReqs } from '../js/engine.js';
import { demoStartLifts } from '../js/demo.js';
import { TUNING } from '../js/config.js';

const startLifts = demoStartLifts();
const user = { createdAt: '2027-01-04', startLifts };       // a Monday
const B = startLifts.bench;
const ex = (over = {}) => [{ id: 'bench', weight: B, sets: 3, ...over }];
const sess = (date, exercises = ex(), extra = {}) => ({ id: 's' + date, date, loggedAt: date + 'T10:00:00', type: 'gym', exercises, ...extra });
const run = (sessions, today, holds = [], settings = {}) => computeState({ user, sessions, holds, today, settings });

// 1. A session earns power; repeating the same weight is not a PR
let s = run([sess('2027-01-04')], '2027-01-04');
assert.ok(s.power > 0 && s.sessionResults['s2027-01-04'].prs.length === 0, 'no PR at starting weight');

// 2. Beating the start by a real jump is a PR and earns more
const pr = run([sess('2027-01-04', ex({ weight: B + 5 }))], '2027-01-04');
assert.equal(pr.sessionResults['s2027-01-04'].prs.length, 1);
assert.ok(pr.power > s.power, 'PR session earns more');

// 3. A tiny bump (0.25kg) is not a PR
const tiny = run([sess('2027-01-04', ex({ weight: B + 0.25 }))], '2027-01-04');
assert.equal(tiny.sessionResults['s2027-01-04'].prs.length, 0);

// 4. Grace: no decay for 4 idle days, then it starts and slows over time
const base = [sess('2027-01-04')];
const p0 = run(base, '2027-01-04').power;
assert.equal(run(base, '2027-01-08').power, p0, 'idle 4 days: no decay yet');
const d5 = run(base, '2027-01-09').power;
assert.ok(d5 < p0, 'decay starts on idle day 5');
const loss1 = p0 - d5;
const loss2 = d5 - run(base, '2027-01-10').power;
assert.ok(loss2 < loss1, 'each decay day is smaller than the last');
assert.ok(run(base, '2027-04-01').power > 0, 'no floor, but never negative');

// 5. Hold pauses everything, travel halves it
const held = run(base, '2027-02-04', [{ id: 'h', type: 'hold', start: '2027-01-05', end: null }]);
assert.equal(held.power, p0, 'hold: no decay');
assert.equal(held.mode, 'hold');
const trav = run(base, '2027-02-04', [{ id: 't', type: 'travel', start: '2027-01-05', end: null }]);
const free = run(base, '2027-02-04');
assert.ok(trav.power > free.power && trav.power < p0, 'travel decays less than normal');

// 6. A home workout resets idle days
const home = run([...base, { id: 'hw', date: '2027-01-08', loggedAt: '2027-01-08T10:00:00', type: 'home' }], '2027-01-12');
assert.ok(home.power > p0 && home.idle === 4);

// 7. Forms: Kaioken needs power AND lifts; extra lifts alone do nothing
assert.equal(requiredWeight(40, 0.9, 2.5), 37.5);
assert.equal(requiredWeight(6, 1.1, 1), 7);
const many = Array.from({ length: 10 }, (_, i) => sess(fromDay(toDay('2027-01-04') + i), ex()));
const k = run(many, '2027-01-13');
assert.ok(k.earned.kaioken && k.accessible.kaioken, 'kaioken earned');

// 8. Dormant: a long break drops below the form's retention power, but the badge stays
const long = computeState({ user, sessions: many, holds: [], today: '2027-06-01', settings: {} }, { tuning: { ...TUNING, decayRate: 0.05 } });
assert.ok(long.earned.kaioken, 'badge kept');
assert.ok(!long.accessible.kaioken && long.shown.id === 'base', 'dormant forms cannot be shown');

// 9. Preview and muscle load
const draft = { id: 'draft', date: '2027-01-12', loggedAt: '2027-01-12T09:00:00', type: 'gym', exercises: ex({ weight: B + 10 }) };
const pv = previewGain({ user, sessions: many, holds: [], today: '2027-01-12', settings: {} }, draft);
assert.ok(pv.gain > 0 && pv.prs.length === 1);
const load = muscleLoad([sess('2027-01-12', ex())], new Date('2027-01-12T11:00:00'));
assert.ok(load.heat.pec_major === 1 && load.glow.pec_major > 0.6 && load.glow.delt_front > 0);
const stale = muscleLoad([sess('2027-01-12', ex())], new Date('2027-01-12T20:00:00'));
assert.equal(stale.glow.pec_major, undefined, 'glow fades after a few hours');


// 10. Weight groups: 2 sets at the start weight then 1 set heavier. The top weight counts for PRs,
//     every set counts for power and the muscle chart.
const grouped = [{ id: 'bench', groups: [{ weight: B, sets: 2, reps: 8 }, { weight: B + 5, sets: 1, reps: 8 }] }];
const g1 = run([sess('2027-01-04', grouped)], '2027-01-04');
assert.equal(g1.sessionResults['s2027-01-04'].prs.length, 1, 'heaviest group sets the PR');
assert.equal(g1.maxLogged.bench, B + 5);
assert.deepEqual(g1.lastGroups.bench.map((g) => g.sets), [2, 1]);
const flat = run([sess('2027-01-04', ex({ weight: B + 5, sets: 3 }))], '2027-01-04');
assert.ok(Math.round(g1.power) !== Math.round(flat.power), 'lighter sets earn less than heavy ones');
const old = run([sess('2027-01-04', [{ id: 'bench', weight: B + 5, sets: 3 }])], '2027-01-04');
assert.equal(Math.round(old.power), Math.round(flat.power), 'old saved sessions still work');
const lg = muscleLoad([sess('2027-01-12', grouped)], new Date('2027-01-12T11:00:00'));
assert.equal(lg.volume.pec_major, 3, 'volume counts every set');

// 11. Custom exercises score power, PRs and the muscle chart, but never gate a form
const cust = { id: 'x-cable', name: 'Cable lateral raise', step: 1, perArm: true, levels: { delt_side: 1, delt_rear: 3 } };
const cuser = { ...user, startLifts: { ...startLifts, 'x-cable': 4 } };
const cin = (sessions, extra = {}) => computeState({ user: cuser, sessions, holds: [], today: '2027-01-04', settings: {}, customExercises: [cust], ...extra });
const cs = cin([sess('2027-01-04', [{ id: 'x-cable', groups: [{ weight: 6, sets: 3, reps: 12 }] }])]);
assert.equal(cs.sessionResults['s2027-01-04'].prs.length, 1, 'custom lift can PR');
const cl = muscleLoad([sess('2027-01-12', [{ id: 'x-cable', weight: 6, sets: 4 }])], new Date('2027-01-12T11:00:00'), { exercises: allExercises([cust]) });
assert.equal(cl.volume.delt_side, 4); assert.equal(cl.volume.delt_rear, 1);
const withC = cin(many, { today: '2027-01-13' });
assert.ok(withC.earned.kaioken, 'custom exercises do not block forms');

// 12. Peak forms: the last tier splits into three, same power, different lifts
import { FORMS } from '../js/config.js';
const peaks = FORMS.filter((f) => f.requires === 'ui_sign');
assert.equal(peaks.length, 3);
assert.ok(peaks.every((f) => f.power === peaks[0].power));
const reqSig = (f) => JSON.stringify(formReqs(f, allExercises()).map((r) => [r.id, r.factor]));
assert.equal(new Set(peaks.map(reqSig)).size, 3, 'every path asks for something different');
// strong across the board (1.9x) and extra strong on pulls (2.4x): 
const strong = Object.fromEntries(Object.entries(startLifts).map(([k, v]) => [k, v * 1.9]));
for (const id of ['chest_row', 'lat_pulldown', 'hammer_curl']) strong[id] = startLifts[id] * 2.4;
const mk = (d, weights) => ({ id: 'p' + d, date: fromDay(d), loggedAt: fromDay(d) + 'T10:00:00', type: 'gym',
  exercises: Object.entries(weights).map(([id, w]) => ({ id, groups: [{ weight: w, sets: 3, reps: 8 }] })) });
const start = toDay('2027-01-04');
const heavy = Array.from({ length: 700 }, (_, i) => mk(start + i, strong));
const tuned = { ...TUNING, sessionBase: 60000 };           // reach the power level quickly
const ps = computeState({ user, sessions: heavy, holds: [], today: fromDay(start + 699), settings: {} }, { tuning: tuned });
assert.ok(ps.earned.ui_sign, 'reached the split');
assert.ok(ps.earned.ui_mastered, 'balanced final form earned');
assert.ok(ps.earned.ssj_g4 && ps.earned.ssj_mastered && ps.earned.ssj3 && ps.earned.ultimate && ps.earned.ssb_kk, 'earlier tiers: both options can be earned');
assert.ok(!ps.earned.beast && !ps.earned.ultra_ego && !ps.earned.ssb_evo, 'harder focus options stay locked');
// any one option of a tier unlocks the next tier
assert.ok(ps.earned.ssj2 && ps.earned.ssj4 && ps.earned.ui_sign);
const nb = ps.nexts.find((n) => n.form.id === 'beast');
assert.ok(nb && nb.powerMet && nb.liftsMet < nb.lifts.length, 'locked paths are offered with their lift progress');
const top = ps.top;
assert.ok(top.id === 'ui_mastered', 'default avatar is the strongest form');

console.log('engine tests passed');

// 13. AI muscle lookup (mocked Gemini)
import { lookupExercise, parseResult, buildPrompt } from '../js/ai.js';
const reply = (obj, ok = true, status = 200) => async () => ({ ok, status, json: async () => obj });
const gem = (t) => ({ candidates: [{ content: { parts: [{ text: t }] } }] });
const r1 = await lookupExercise('Incline dumbbell press', { apiKey: 'k', fetchImpl: reply(gem('```json\n{"levels":{"pec_major":1,"delt_front":2,"triceps":3,"fake_muscle":1,"abs":9},"perArm":true,"step":2,"note":"Press."}\n```')) });
assert.deepEqual(r1.levels, { pec_major: 1, delt_front: 2, triceps: 3 }, 'unknown muscles and bad levels are dropped');
assert.equal(r1.perArm, true); assert.equal(r1.step, 2);
assert.throws(() => parseResult('{"error":"not an exercise"}'), /not an exercise/);
assert.throws(() => parseResult('{"levels":{"x":1}}'), /known muscles/);
await assert.rejects(lookupExercise('x', { apiKey: 'k', fetchImpl: reply({ error: { message: 'API key not valid' } }, false, 400) }), /rejected the API key/);
await assert.rejects(lookupExercise('x', { apiKey: 'k', fetchImpl: reply({}, false, 429) }), /quota/);
await assert.rejects(lookupExercise('x', { apiKey: '', fetchImpl: reply({}) }), /API key/);
let seen; await lookupExercise('Leg press', { apiKey: 'KEY', model: 'm1', fetchImpl: async (u, o) => { seen = { u, o }; return { ok: true, json: async () => gem('{"levels":{"quad_rf":1}}') }; } });
assert.ok(seen.u.includes('/models/m1:generateContent') && seen.o.headers['x-goog-api-key'] === 'KEY' && !seen.u.includes('KEY'), 'key goes in a header, not the URL');
assert.ok(buildPrompt('Leg press').includes('quad_rf'));
console.log('ai tests passed');

// 14. retired or missing models
import { cleanModel } from '../js/ai.js';
assert.equal(cleanModel('Gemini-2.5-flash'), 'gemini-3.5-flash-lite');
const tried = [];
await lookupExercise('Leg press', { apiKey: 'k', model: 'nope', fetchImpl: async (u) => { tried.push(u.split('/models/')[1]); return tried.length === 1 ? { ok: false, status: 404, json: async () => ({}) } : { ok: true, json: async () => gem('{"levels":{"quad_rf":1}}') }; } });
assert.deepEqual(tried, ['nope:generateContent', 'gemini-3.5-flash-lite:generateContent']);
console.log('model fallback tests passed');

// 15. power follows sets, not the number of exercises
const one = (exs) => computeState({ user, sessions: [{ id: 'v', date: '2027-01-04', loggedAt: '2027-01-04T10:00:00', type: 'gym', exercises: exs }], holds: [], today: '2027-01-04', settings: {} }).sessionResults.v.gain;
const w = startLifts.bench, f = startLifts.chest_fly;
assert.equal(one([{ id: 'bench', weight: w, sets: 6 }]), one([{ id: 'bench', weight: w, sets: 3 }, { id: 'chest_fly', weight: f, sets: 3 }]));
assert.equal(one([{ id: 'bench', weight: w, sets: 9 }]) - one([{ id: 'bench', weight: w, sets: 3 }]), 6 * TUNING.setPower);
console.log('volume tests passed');

// 16. heavier sets earn more, per group
const lightGain = one([{ id: 'bench', weight: w, sets: 3 }]), heavyGain = one([{ id: 'bench', weight: w * 2, sets: 3 }]);
assert.ok(heavyGain > lightGain);
const set = (kg) => TUNING.setPower * (kg / w) ** TUNING.loadExp;
const groupedGain = computeState({ user, sessions: [{ id: 'g', date: '2027-01-04', loggedAt: '2027-01-04T10:00:00', type: 'gym', exercises: [{ id: 'bench', groups: [{ weight: w, sets: 2, reps: 8 }, { weight: w * 0.5, sets: 1, reps: 8 }] }] }], holds: [], today: '2027-01-04', settings: {} }).sessionResults.g.gain;
assert.ok(Math.abs(groupedGain - (TUNING.sessionBase + 2 * set(w) + set(w * 0.5))) < 1e-6);
console.log('load tests passed');

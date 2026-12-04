import assert from 'node:assert/strict';
import { computeState, previewGain, muscleLoad, requiredWeight, toDay, fromDay } from '../js/engine.js';
import { demoStartLifts } from '../js/demo.js';
import { TUNING } from '../js/config.js';

const startLifts = demoStartLifts();
const user = { createdAt: '2027-01-04', startLifts };       // a Monday
const ex = (over = {}) => [{ id: 'bench', weight: 40, sets: 3, ...over }];
const sess = (date, exercises = ex(), extra = {}) => ({ id: 's' + date, date, loggedAt: date + 'T10:00:00', type: 'gym', exercises, ...extra });
const run = (sessions, today, holds = [], settings = {}) => computeState({ user, sessions, holds, today, settings });

// 1. A session earns power; repeating the same weight is not a PR
let s = run([sess('2027-01-04')], '2027-01-04');
assert.ok(s.power > 0 && s.sessionResults['s2027-01-04'].prs.length === 0, 'no PR at starting weight');

// 2. Beating the start by a real jump is a PR and earns more
const pr = run([sess('2027-01-04', ex({ weight: 45 }))], '2027-01-04');
assert.equal(pr.sessionResults['s2027-01-04'].prs.length, 1);
assert.ok(pr.power > s.power, 'PR session earns more');

// 3. A tiny bump (0.25kg) is not a PR
const tiny = run([sess('2027-01-04', ex({ weight: 40.25 }))], '2027-01-04');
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
const many = Array.from({ length: 6 }, (_, i) => sess(fromDay(toDay('2027-01-04') + i), ex()));
const k = run(many, '2027-01-09');
assert.ok(k.earned.kaioken && k.accessible.kaioken, 'kaioken earned');

// 8. Dormant: a long break drops below the form's retention power, but the badge stays
const long = computeState({ user, sessions: many, holds: [], today: '2027-06-01', settings: {} }, { tuning: { ...TUNING, decayRate: 0.05 } });
assert.ok(long.earned.kaioken, 'badge kept');
assert.ok(!long.accessible.kaioken && long.shown.id === 'base', 'dormant forms cannot be shown');

// 9. Preview and muscle load
const draft = { id: 'draft', date: '2027-01-12', loggedAt: '2027-01-12T09:00:00', type: 'gym', exercises: ex({ weight: 50 }) };
const pv = previewGain({ user, sessions: many, holds: [], today: '2027-01-12', settings: {} }, draft);
assert.ok(pv.gain > 0 && pv.prs.length === 1);
const load = muscleLoad([sess('2027-01-12', ex())], new Date('2027-01-12T11:00:00'));
assert.ok(load.heat.pec_major === 1 && load.glow.pec_major > 0.6 && load.glow.delt_front > 0);
const stale = muscleLoad([sess('2027-01-12', ex())], new Date('2027-01-12T20:00:00'));
assert.equal(stale.glow.pec_major, undefined, 'glow fades after a few hours');

console.log('engine tests passed');

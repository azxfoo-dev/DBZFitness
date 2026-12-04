// Everything you might want to tweak lives here: tuning numbers, exercises,
// muscles and forms. The engine reads these; nothing else hard-codes them.

export const TUNING = {
  weeklyTarget: 3,        // sessions per week that keep the streak bonus alive

  // Power earned per session
  sessionBase: 2000,
  exercisePower: 300,     // per exercise logged (scaled by sets / 3, clamped 0.5-1.5)
  homeGain: 2200,         // a home / travel workout (no exercise detail)

  // PRs: weight must beat the last PR by max(prMinKg, prMinPct of it)
  prMinKg: 0.5,
  prMinPct: 0.025,
  prBase: 2500,
  prPerPct: 450,          // extra power per % gained...
  prPctCap: 12,           // ...up to this many %
  prFade: 0.12,           // every earlier PR on the same lift trims the next one
  prFloor: 0.4,           // ...but never below 40%

  // Every session is worth more as your lifts grow: (average best / start) ^ strengthExp
  strengthExp: 1.3,

  // Weekly streak bonus (consecutive weeks that hit the target)
  streakStep: 0.04,
  streakCap: 0.4,

  // Decay
  graceDays: 4,           // no decay until this many idle days have passed
  decayRate: 0.010,       // share of power lost on the first decay day
  decaySlow: 0.12,        // decay slows as the break gets longer: rate / (1 + slow * k)
  travelFactor: 0.5,      // travel mode halves the decay

  // Forms
  dormantRatio: 0.9,      // an earned form goes dormant below 90% of its power

  // Body chart
  glowHours: 6,           // muscles glow after a workout for about this long
  heatDays: 14,           // heat map window
};

// kg is the unit. perArm means the number is per dumbbell.
// m = how hard each muscle works (1 = primary, lower = secondary).
export const EXERCISES = [
  { id: 'bench', name: 'Bench press', step: 2.5, perArm: false, suggested: null,
    m: { pec_major: 1, delt_front: 0.5, triceps: 0.6, serratus: 0.25 } },
  { id: 'chest_fly', name: 'Chest fly', step: 2.5, perArm: false, suggested: null,
    m: { pec_major: 1, delt_front: 0.35, serratus: 0.2, biceps: 0.15 } },
  { id: 'lateral_raise', name: 'Lateral raise', step: 1, perArm: true, suggested: null,
    m: { delt_side: 1, delt_front: 0.25, trap_upper: 0.35 } },
  { id: 'hammer_curl', name: 'Hammer curl', step: 1, perArm: true, suggested: null,
    m: { biceps: 1, forearm_flex: 0.55 } },
  { id: 'tricep_pushdown', name: 'Triceps pushdown', step: 2.5, perArm: false, suggested: null,
    m: { triceps: 1, forearm_ext: 0.25 } },
  { id: 'shoulder_press', name: 'Shoulder press', step: 1, perArm: true, suggested: null,
    m: { delt_front: 1, delt_side: 0.7, triceps: 0.55, trap_upper: 0.4, serratus: 0.2 } },
  { id: 'chest_row', name: 'Chest-supported row', step: 1, perArm: true, suggested: null,
    m: { rhomboids: 1, trap_mid: 0.7, lats: 0.7, delt_rear: 0.6, teres: 0.5, biceps: 0.4, forearm_flex: 0.25 } },
  { id: 'leg_ext', name: 'Leg extension', step: 2.5, perArm: false, suggested: null,
    m: { quad_rf: 1, quad_vl: 0.9, quad_vm: 0.9 } },
  { id: 'lat_pulldown', name: 'Lat pulldown', step: 2.5, perArm: false, suggested: null,
    m: { lats: 1, teres: 0.6, biceps: 0.5, rhomboids: 0.4, trap_mid: 0.4, delt_rear: 0.3, forearm_flex: 0.35 } },
  { id: 'ham_curl', name: 'Hamstring curl', step: 2.5, perArm: false, suggested: null,
    m: { ham_bf: 1, ham_st: 1, calves: 0.35, glutes: 0.15 } },
  { id: 'cable_crunch', name: 'Kneeling cable crunch', step: 2.5, perArm: false, suggested: null,
    m: { abs: 1, obliques: 0.45, serratus: 0.2 } },
];

export const MUSCLES = {
  pec_major: 'Chest', serratus: 'Serratus', delt_front: 'Front delts', delt_side: 'Side delts',
  delt_rear: 'Rear delts', biceps: 'Biceps', triceps: 'Triceps', forearm_flex: 'Forearm flexors',
  forearm_ext: 'Forearm extensors', abs: 'Abs', obliques: 'Obliques', quad_rf: 'Rectus femoris',
  quad_vl: 'Outer quad', quad_vm: 'Inner quad', adductors: 'Adductors', tibialis: 'Tibialis',
  trap_upper: 'Upper traps', trap_mid: 'Mid and lower traps', rhomboids: 'Rhomboids',
  teres: 'Teres and rotator cuff', lats: 'Lats', erectors: 'Lower back', glutes: 'Glutes',
  ham_bf: 'Outer hamstring', ham_st: 'Inner hamstring', calves: 'Calves',
};

// power: power level needed. liftFactor: share of your starting weight you must have
// lifted (best logged). lifts: which exercises are checked ('all' or a list).
// Visuals: aura colours, eye colour, hair (colour, spikes, length, droop, sparks).
// Thresholds below come from tools/simulate.mjs (typical lifter, ~3.5 sessions a week).
export const FORMS = [
  { id: 'base', name: 'Base Form', power: 0, liftFactor: 0, lifts: [],
    aura: '#8d96b0', aura2: '#5b6380', eyes: '#c9cfe0', eyeGlow: 0.3,
    hair: { color: '#0d0f16', spikes: 7, length: 1, droop: 0 }, sparks: 0 },
  { id: 'kaioken', name: 'Kaioken', power: 10000, liftFactor: 0.9,
    lifts: ['bench', 'shoulder_press', 'hammer_curl', 'leg_ext'],
    aura: '#ff3b30', aura2: '#a30f08', eyes: '#ff6b5e', eyeGlow: 0.7,
    hair: { color: '#0d0f16', spikes: 7, length: 1, droop: 0 }, sparks: 0 },
  { id: 'ssj', name: 'Super Saiyan', power: 80000, liftFactor: 0.95, lifts: 'all',
    aura: '#ffd23f', aura2: '#ff9d00', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffd23f', spikes: 9, length: 1.45, droop: 0 }, sparks: 0 },
  { id: 'ssj_asc', name: 'Ascended Super Saiyan', power: 205000, liftFactor: 1.0, lifts: 'all',
    aura: '#ffd23f', aura2: '#ff9d00', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffd23f', spikes: 10, length: 1.7, droop: 0 }, sparks: 0 },
  { id: 'ssj_ultra', name: 'Ultra Super Saiyan', power: 345000, liftFactor: 1.1, lifts: 'all',
    aura: '#ffd23f', aura2: '#ff9d00', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffd23f', spikes: 11, length: 1.9, droop: 0 }, sparks: 1 },
  { id: 'ssj2', name: 'Super Saiyan 2', power: 515000, liftFactor: 1.15, lifts: 'all',
    aura: '#ffe36b', aura2: '#ffb300', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffe36b', spikes: 10, length: 1.8, droop: 0 }, sparks: 3 },
  { id: 'ssj3', name: 'Super Saiyan 3', power: 740000, liftFactor: 1.25, lifts: 'all',
    aura: '#ffe36b', aura2: '#ffb300', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffe36b', spikes: 9, length: 2.2, droop: 1 }, sparks: 3 },
  { id: 'ssj4', name: 'Super Saiyan 4', power: 920000, liftFactor: 1.3, lifts: 'all',
    aura: '#ff4d3a', aura2: '#a3140a', eyes: '#ffd23f', eyeGlow: 1,
    hair: { color: '#2a0d10', spikes: 10, length: 1.9, droop: 1 }, sparks: 2 },
  { id: 'ssg', name: 'Super Saiyan God', power: 1190000, liftFactor: 1.4, lifts: 'all',
    aura: '#ff2d55', aura2: '#8f0a2b', eyes: '#ff5a76', eyeGlow: 1,
    hair: { color: '#ff2d55', spikes: 8, length: 1.4, droop: 0 }, sparks: 0 },
  { id: 'ssb', name: 'Super Saiyan Blue', power: 1440000, liftFactor: 1.45, lifts: 'all',
    aura: '#38b6ff', aura2: '#0b6bd6', eyes: '#9be7ff', eyeGlow: 1,
    hair: { color: '#38b6ff', spikes: 8, length: 1.5, droop: 0 }, sparks: 1 },
  { id: 'ssb_kk', name: 'Blue Kaioken', power: 1740000, liftFactor: 1.5, lifts: 'all',
    aura: '#ff5fa2', aura2: '#2b6cff', eyes: '#ff8fc0', eyeGlow: 1,
    hair: { color: '#38b6ff', spikes: 9, length: 1.65, droop: 0 }, sparks: 2 },
  { id: 'ui_sign', name: 'Ultra Instinct Sign', power: 2030000, liftFactor: 1.55, lifts: 'all',
    aura: '#b8c6ff', aura2: '#6f86d6', eyes: '#dfe6ff', eyeGlow: 1,
    hair: { color: '#9fb0e8', spikes: 8, length: 1.5, droop: 0 }, sparks: 1 },
  { id: 'ui', name: 'Ultra Instinct', power: 2360000, liftFactor: 1.6, lifts: 'all',
    aura: '#e4ebff', aura2: '#8da2ff', eyes: '#f4f7ff', eyeGlow: 1,
    hair: { color: '#dfe6ff', spikes: 8, length: 1.55, droop: 0 }, sparks: 1 },
  { id: 'ui_mastered', name: 'Mastered Ultra Instinct', power: 2580000, liftFactor: 1.65, lifts: 'all',
    aura: '#ffffff', aura2: '#aebcff', eyes: '#ffffff', eyeGlow: 1,
    hair: { color: '#f2f5ff', spikes: 9, length: 1.8, droop: 1 }, sparks: 2 },
];

// Fun extra: crossing this shows a one-off message.
export const OVER_9000 = 9000;

// Everything you might want to tweak lives here: tuning numbers, exercises,
// muscles and forms. The engine reads these; nothing else hard-codes them.

export const TUNING = {
  weeklyTarget: 3,        // sessions per week that keep the streak bonus alive

  // Power earned per session
  sessionBase: 1000,
  setPower: 200,          // per set at your starting weight, so power follows training volume
  loadExp: 1.5,           // heavier sets are worth more: (weight / starting weight) ^ loadExp
  loadMin: 0.5,
  loadMax: 3,             // cap on that ratio (guards against typos)
  homeGain: 1500,         // a home / travel workout (no exercise detail)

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

// Muscle picker for your own exercises: how hard a muscle works, and what it counts for.
export const LEVEL_NAMES = { 1: 'Primary', 2: 'Secondary', 3: 'Tertiary' };
export const LEVEL_VALUES = { 1: 1, 2: 0.5, 3: 0.25 };
export const MUSCLE_GROUPS = [
  ['Upper body', ['pec_major', 'serratus', 'delt_front', 'delt_side', 'delt_rear', 'biceps', 'triceps',
    'forearm_flex', 'forearm_ext', 'trap_upper', 'trap_mid', 'rhomboids', 'teres', 'lats']],
  ['Core', ['abs', 'obliques', 'erectors']],
  ['Lower body', ['glutes', 'quad_rf', 'quad_vl', 'quad_vm', 'adductors', 'ham_bf', 'ham_st', 'calves', 'tibialis']],
];

/** Turn a saved custom exercise ({id,name,step,perArm,levels}) into a full exercise. */
export function buildCustom(c) {
  const m = {};
  for (const [muscle, lvl] of Object.entries(c.levels || {})) if (LEVEL_VALUES[lvl]) m[muscle] = LEVEL_VALUES[lvl];
  return { id: c.id, name: c.name, step: c.step || 2.5, perArm: !!c.perArm, archived: !!c.archived, custom: true, levels: c.levels || {}, m };
}

// power: power level needed. liftFactor: share of your starting weight you must have
// lifted (best logged). lifts: which exercises are checked ('all' or a list).
// focus: lifts that need a different factor than the rest (used by the peak forms).
// requires: the form (or list of forms, any one of them) you must have first (defaults to the one above it).
// alt: a side option in the same tier as a sibling form: same power, different lift focus.
// Visuals: aura colours, eye colour, hair (colour, spikes, length, droop, sparks).
// Thresholds below come from tools/simulate.mjs (typical lifter, ~3.5 sessions a week).
// Your own exercises never gate a form; only the built-in lifts above do.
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
  { id: 'ssj_asc', name: 'Super Saiyan Grade 2', power: 205000, liftFactor: 1.0, lifts: 'all',
    aura: '#ffd23f', aura2: '#ff9d00', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffd23f', spikes: 10, length: 1.7, droop: 0 }, sparks: 0 },
  { id: 'ssj_ultra', name: 'Super Saiyan Grade 3', power: 345000, liftFactor: 1.1, lifts: 'all',
    aura: '#ffd23f', aura2: '#ff9d00', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffd23f', spikes: 11, length: 1.9, droop: 0 }, sparks: 1 },
  // Tier: Grade 4 or Mastered Super Saiyan
  { id: 'ssj_g4', name: 'Super Saiyan Grade 4', power: 515000, liftFactor: 1.15, lifts: 'all',
    tag: 'Balanced: every lift',
    aura: '#ffd23f', aura2: '#ff9d00', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffd23f', spikes: 12, length: 2.1, droop: 0 }, sparks: 2 },
  { id: 'ssj_mastered', name: 'Mastered Super Saiyan', alt: true, power: 515000, liftFactor: 0.97, lifts: 'all', requires: 'ssj_ultra',
    focus: { ids: ['leg_ext', 'ham_curl', 'cable_crunch'], factor: 1.5 },
    tag: 'Legs and core focus',
    aura: '#fff1a8', aura2: '#ffc830', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffe98a', spikes: 9, length: 1.5, droop: 0 }, sparks: 0 },
  { id: 'ssj2', name: 'Super Saiyan 2', power: 740000, liftFactor: 1.25, lifts: 'all', requires: ['ssj_g4', 'ssj_mastered'],
    aura: '#ffe36b', aura2: '#ffb300', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffe36b', spikes: 10, length: 1.8, droop: 0 }, sparks: 3 },
  // Tier: Super Saiyan 3 or Ultimate
  { id: 'ssj3', name: 'Super Saiyan 3', power: 920000, liftFactor: 1.3, lifts: 'all', requires: 'ssj2',
    tag: 'Balanced: every lift',
    aura: '#ffe36b', aura2: '#ffb300', eyes: '#46e6c9', eyeGlow: 1,
    hair: { color: '#ffe36b', spikes: 9, length: 2.2, droop: 1 }, sparks: 3 },
  { id: 'ultimate', name: 'Ultimate', alt: true, power: 920000, liftFactor: 1.09, lifts: 'all', requires: 'ssj2',
    focus: { ids: ['chest_row', 'lat_pulldown', 'hammer_curl'], factor: 1.55 },
    tag: 'Pull focus: back and biceps',
    aura: '#d9ecff', aura2: '#6aa6ff', eyes: '#ffffff', eyeGlow: 1,
    hair: { color: '#2a3150', spikes: 9, length: 1.7, droop: 0 }, sparks: 2 },
  { id: 'ssj4', name: 'Super Saiyan 4', power: 1190000, liftFactor: 1.4, lifts: 'all', requires: ['ssj3', 'ultimate'],
    aura: '#ff4d3a', aura2: '#a3140a', eyes: '#ffd23f', eyeGlow: 1,
    hair: { color: '#2a0d10', spikes: 10, length: 1.9, droop: 1 }, sparks: 2 },
  { id: 'ssg', name: 'Super Saiyan God', power: 1440000, liftFactor: 1.45, lifts: 'all',
    aura: '#ff2d55', aura2: '#8f0a2b', eyes: '#ff5a76', eyeGlow: 1,
    hair: { color: '#ff2d55', spikes: 8, length: 1.4, droop: 0 }, sparks: 0 },
  { id: 'ssb', name: 'Super Saiyan Blue', power: 1740000, liftFactor: 1.5, lifts: 'all',
    aura: '#38b6ff', aura2: '#0b6bd6', eyes: '#9be7ff', eyeGlow: 1,
    hair: { color: '#38b6ff', spikes: 8, length: 1.5, droop: 0 }, sparks: 1 },
  // Tier: Blue Kaioken or Blue Evolution
  { id: 'ssb_kk', name: 'Super Saiyan Blue Kaioken', power: 2030000, liftFactor: 1.55, lifts: 'all', requires: 'ssb',
    tag: 'Balanced: every lift',
    aura: '#ff5fa2', aura2: '#2b6cff', eyes: '#ff8fc0', eyeGlow: 1,
    hair: { color: '#38b6ff', spikes: 9, length: 1.65, droop: 0 }, sparks: 2 },
  { id: 'ssb_evo', name: 'Super Saiyan Blue Evolution', alt: true, power: 2030000, liftFactor: 1.3, lifts: 'all', requires: 'ssb',
    focus: { ids: ['leg_ext', 'ham_curl', 'cable_crunch'], factor: 2.0 },
    tag: 'Legs and core focus',
    aura: '#2f8bff', aura2: '#4b2bd6', eyes: '#d6f1ff', eyeGlow: 1,
    hair: { color: '#2f8bff', spikes: 8, length: 1.9, droop: 0 }, sparks: 2 },
  { id: 'ui_sign', name: 'Ultra Instinct Omen', power: 2360000, liftFactor: 1.6, lifts: 'all', requires: ['ssb_kk', 'ssb_evo'],
    aura: '#b8c6ff', aura2: '#6f86d6', eyes: '#dfe6ff', eyeGlow: 1,
    hair: { color: '#9fb0e8', spikes: 8, length: 1.5, droop: 0 }, sparks: 1 },
  // Tier: Mastered Ultra Instinct, Ultra Ego or Beast
  { id: 'ui_mastered', name: 'Mastered Ultra Instinct', power: 2580000, liftFactor: 1.65, lifts: 'all', requires: 'ui_sign',
    tag: 'Balanced: every lift',
    aura: '#ffffff', aura2: '#aebcff', eyes: '#ffffff', eyeGlow: 1,
    hair: { color: '#f2f5ff', spikes: 9, length: 1.8, droop: 1 }, sparks: 2 },
  { id: 'ultra_ego', name: 'Ultra Ego', alt: true, power: 2580000, liftFactor: 1.4, lifts: 'all', requires: 'ui_sign',
    focus: { ids: ['lateral_raise', 'shoulder_press', 'hammer_curl', 'tricep_pushdown'], factor: 1.95 },
    tag: 'Arms and shoulders focus',
    aura: '#a24bff', aura2: '#4a1a8f', eyes: '#ffb3f0', eyeGlow: 1,
    hair: { color: '#2b1745', spikes: 8, length: 1.6, droop: 0 }, sparks: 2 },
  { id: 'beast', name: 'Beast', alt: true, power: 2580000, liftFactor: 1.4, lifts: 'all', requires: 'ui_sign',
    focus: { ids: ['bench', 'chest_fly', 'shoulder_press', 'tricep_pushdown'], factor: 1.95 },
    tag: 'Push focus: chest, shoulders, triceps',
    aura: '#ff3b5c', aura2: '#7a0f2a', eyes: '#ff7a8f', eyeGlow: 1,
    hair: { color: '#f4f6ff', spikes: 9, length: 2.1, droop: 1 }, sparks: 3 },
];

// Fun extra: crossing this shows a one-off message.
export const OVER_9000 = 9000;

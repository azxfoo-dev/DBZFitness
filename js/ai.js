// Looks up which muscles an exercise trains using Google's Gemini API.
// The call goes straight from this phone to Google with the user's own key.
import { MUSCLES, LEVEL_NAMES } from './config.js';

export const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACKS = [DEFAULT_MODEL, 'gemini-3.8-flash'];
const RETIRED = ['gemini-2.5-flash', 'gemini-2.5-pro'];

/** Model ids are lowercase with no spaces (phones like to capitalise them); swap out retired ones. */
export const cleanModel = (m) => {
  const id = String(m || '').trim().toLowerCase().replace(/^models\//, '').replace(/\s+/g, '-');
  return !id || RETIRED.includes(id) ? DEFAULT_MODEL : id;
};
const KEY_STORE = 'power-level:gemini-key';
const MODEL_STORE = 'power-level:gemini-model';
const STEPS = [1, 2, 2.5, 5];

const ls = (fn) => { try { return fn(localStorage); } catch { return null; } };
export const getKey = () => ls((s) => s.getItem(KEY_STORE)) || '';
export const getModel = () => cleanModel(ls((s) => s.getItem(MODEL_STORE)));
export const setKey = (k) => ls((s) => (k ? s.setItem(KEY_STORE, k.trim()) : s.removeItem(KEY_STORE)));
export const setModel = (m) => ls((s) => (cleanModel(m) !== DEFAULT_MODEL ? s.setItem(MODEL_STORE, cleanModel(m)) : s.removeItem(MODEL_STORE)));

export function buildPrompt(name) {
  const list = Object.entries(MUSCLES).map(([id, label]) => `${id} = ${label}`).join('\n');
  return `You are an exercise-science assistant. For the gym exercise named "${name}", say which muscles it trains.

Use ONLY these muscle ids (id = label):
${list}

Rank each muscle you include as 1 (primary mover), 2 (secondary, assists substantially) or 3 (tertiary, stabiliser or minor help). Include at most 3 primary, 5 secondary and 6 tertiary muscles, and leave out muscles that are barely involved. Also say whether weight is usually counted per arm/hand (dumbbells, single-arm work) rather than total (barbells, machines, cables), and the smallest sensible weight jump in kg: one of 1, 2, 2.5 or 5.

If this is not a real strength exercise, return {"error": "short reason"}.
Reply with JSON only, in this shape:
{"levels": {"<muscle id>": 1, "<muscle id>": 2}, "perArm": false, "step": 2.5, "note": "one short sentence on the movement"}`;
}

/** Validate whatever the model returned. Throws if nothing usable. */
export function parseResult(text) {
  let t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  let o;
  try { o = JSON.parse(t); } catch { const m = t.match(/\{[\s\S]*\}/); if (!m) throw new Error('The AI reply was not understood. Try again.'); o = JSON.parse(m[0]); }
  if (o.error) throw new Error(String(o.error).slice(0, 140));
  const levels = {};
  for (const [id, v] of Object.entries(o.levels || {})) {
    const n = Math.round(Number(v));
    if (MUSCLES[id] && n >= 1 && n <= 3) levels[id] = n;
  }
  if (!Object.keys(levels).length) throw new Error('The AI did not return any known muscles. Try again or pick them yourself.');
  const step = STEPS.includes(Number(o.step)) ? Number(o.step) : 2.5;
  return { levels, perArm: o.perArm === true, step, note: String(o.note || '').slice(0, 200) };
}

export async function lookupExercise(name, { apiKey = getKey(), model = getModel(), fetchImpl = fetch } = {}) {
  if (!apiKey) throw new Error('Add your Gemini API key first.');
  if (!name.trim()) throw new Error('Type the exercise name first.');
  // try the chosen model, then known current ones if Google says it does not exist
  const chosen = cleanModel(model);
  let res;
  for (const id of new Set([chosen, ...FALLBACKS])) {
    try {
      res = await fetchImpl(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(id)}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [{ parts: [{ text: buildPrompt(name.trim()) }] }],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      });
    } catch { throw new Error('Could not reach Google. Check your connection.'); }
    if (res.status !== 404) break;
  }
  if (!res.ok) {
    let msg = '';
    try { msg = (await res.json())?.error?.message || ''; } catch { /* ignore */ }
    if (res.status === 400 && /api key/i.test(msg)) throw new Error('Google rejected the API key. Check it in Settings.');
    if (res.status === 401 || res.status === 403) throw new Error('Google rejected the API key or this model. Check them in Settings.');
    if (res.status === 404) throw new Error(`Model "${chosen}" and the backup models were not found. Check the model name in Settings.`);
    if (res.status === 429) throw new Error('Gemini rate or quota limit hit. Wait a minute and try again.');
    throw new Error(`Gemini error ${res.status}${msg ? ': ' + msg.slice(0, 120) : ''}`);
  }
  const data = await res.json();
  const text = (data?.candidates?.[0]?.content?.parts || []).map((p) => p.text || '').join('');
  if (!text) throw new Error('Gemini returned no answer. Try again.');
  return parseResult(text);
}

export const levelSummary = (levels) => Object.entries(levels).sort((a, b) => a[1] - b[1]).map(([id, l]) => `${MUSCLES[id]} (${LEVEL_NAMES[l]})`).join(', ');

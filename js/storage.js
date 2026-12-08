// Storage adapter. The app only talks to this interface, so going public later
// means writing another adapter (Supabase, Firebase, your own API) with the
// same four async methods, plus a real user id from a login.
//
//   load()           -> state or null
//   save(state)      -> void
//   exportJson()     -> string
//   importJson(text) -> state   (validates, then replaces)
//
// State shape: { version, user, sessions, holds, settings }

export const STATE_VERSION = 1;

export function currentUserId() {
  // Single-user for now. A login system would return the signed-in user's id here.
  return 'local';
}

export function emptyState() {
  return {
    version: STATE_VERSION,
    user: null,       // { id, name, bodyweight, startLifts, createdAt }
    sessions: [],     // { id, date, loggedAt, type: 'gym'|'home', exercises: [{id, weight, sets}] }
    holds: [],        // { id, type: 'hold'|'travel', start, end|null }
    settings: { avatarForm: null, weeklyTarget: 3 },
    customExercises: [],  // { id, name, step, perArm, archived, levels: {muscle: 1|2|3} }
  };
}

function validate(s) {
  if (!s || typeof s !== 'object') throw new Error('Not a valid backup file.');
  if (!Array.isArray(s.sessions) || !Array.isArray(s.holds)) throw new Error('Backup is missing sessions or holds.');
  return { ...emptyState(), ...s, settings: { ...emptyState().settings, ...(s.settings || {}) } };
}

export function createLocalStorage(userId = currentUserId()) {
  const key = `power-level:v${STATE_VERSION}:${userId}`;
  return {
    async load() {
      try {
        const raw = localStorage.getItem(key);
        return raw ? validate(JSON.parse(raw)) : null;
      } catch (e) {
        console.warn('Could not read saved data', e);
        return null;
      }
    },
    async save(state) {
      try { localStorage.setItem(key, JSON.stringify(state)); return true; }
      catch (e) { console.warn('Could not save', e); return false; }
    },
    exportJson(state) { return JSON.stringify(state, null, 2); },
    importJson(text) { return validate(JSON.parse(text)); },
    async clear() { try { localStorage.removeItem(key); } catch { /* ignore */ } },
  };
}

/** In-memory adapter for demo mode and tests: nothing is persisted. */
export function createMemoryStorage(initial = null) {
  let data = initial;
  return {
    async load() { return data; },
    async save(s) { data = s; return true; },
    exportJson(s) { return JSON.stringify(s, null, 2); },
    importJson(t) { return validate(JSON.parse(t)); },
    async clear() { data = null; },
  };
}

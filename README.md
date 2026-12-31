# Power Level

A Dragon Ball style gym tracker that runs in your phone's browser and installs to the home screen.
Every session raises your **power level**, PRs raise it more, and you unlock **forms** (Kaioken up to
Mastered Ultra Instinct) when both your power and your lifts reach the targets. A front and back
**muscle chart** glows after a workout and shows a 14-day heat map of what you have trained.

No build step, no dependencies. It is plain HTML, CSS and JavaScript modules.

## Run it

```bash
python3 -m http.server 8000      # then open http://localhost:8000
```

Try it with sample data (nothing is saved): `http://localhost:8000/?demo=1`
Jump to a tab: `?demo=1&tab=body&mode=heat` (`profile`, `log`, `body`, `lifts`, `settings`).

## Put it on your phone (GitHub Pages)

1. Push this folder to a GitHub repository.
2. Repository **Settings → Pages → Build and deployment**: deploy from branch `main`, folder `/ (root)`.
3. Open `https://<your-username>.github.io/<repo-name>/` on your phone.
4. Safari: Share → **Add to Home Screen**. Chrome: menu → **Install app**.

Your data lives in the phone's browser storage. Use **Settings → Export backup** now and then.
When you change files and redeploy, bump `VERSION` in `sw.js` so phones pick up the update.

## How power works

Power is never stored. It is replayed from your logs every time (`js/engine.js`), so you can retune
anything in `js/config.js` without losing history.

- **Session**: a base amount plus a little per exercise (scaled by sets).
- **PR**: beat your last PR by at least 2.5% (and 0.5 kg). Worth more for bigger jumps, a little less
  each time you PR the same lift.
- **Strength bonus**: sessions are worth more as your lifts grow, so plateaus slow you down.
- **Streak bonus**: consecutive weeks that hit your weekly target.
- **Decay**: after 4 days without a session power drops a little each day, and the drop slows the
  longer the break. There is no floor. **On hold** freezes everything, **Travel** halves the decay,
  and a **Home** workout resets the clock.
- **Forms**: need a power level and a target weight on the listed lifts (a multiple of your starting
  weights). Earned forms stay as badges. If power falls below 90% of a form's level it goes
  dormant: still shown, but not selectable as your avatar until you win the power back.

Form levels came from `node tools/simulate.mjs`: a typical lifter at ~3.5 sessions a week unlocks
Kaioken in about a week, Super Saiyan at about 1 month, then a new form every 1 to 2.5 months, ending
near 22 months. Run it again after changing `TUNING`, then copy the suggested levels into `FORMS`.

## Files

| File | What it does |
| --- | --- |
| `js/config.js` | Tuning numbers, exercises (with the muscles each one works), muscles, forms |
| `js/engine.js` | The power engine and muscle load. Pure functions, no DOM |
| `js/storage.js` | Storage adapter (localStorage). The only place data is read or written |
| `js/anatomy.js` | Body geometry and the front/back muscle chart |
| `js/avatar.js` | Silhouette avatar, aura, hair, eyes and form badges |
| `js/app.js` | The screens |
| `js/demo.js` | Fake history for demo mode and the simulator |
| `tools/` | `simulate.mjs` (pacing), `test.mjs` (engine tests), screenshot helpers |

Tests: `node tools/test.mjs`

## If you ever make it public

It is built so this is a swap, not a rewrite:

- **Accounts and sync**: write another adapter with the same four methods as `createLocalStorage`
  (Supabase and Firebase both suit this) and return a real user id from `currentUserId()`.
  Every record already hangs off one `user` object.
- **Friends and leaderboards**: these need a server that knows everyone's logs. Because power is
  computed from logs, the server can run `computeState` itself, which also stops people typing in a
  fake power level. Store only logs, never a power number.
- **Everyone's pacing**: form lift targets are multiples of each person's own starting weights, so
  they already scale to a beginner or an experienced lifter.
- **Not done yet**: login, privacy settings, moderation and rate limits. Treat those as the real work.

## v2 additions

- **Varying weights**: each exercise in the Log can hold several weight groups (sets x reps at a weight). The heaviest group sets the PR; every set counts toward volume.
- **Your own exercises**: Log or Settings, "+ Add exercise". Pick primary, secondary and tertiary muscles (full, half, quarter credit). They earn PRs and light up the body chart but never gate a form. Hide instead of delete to keep history.
- **Form tiers with choices**: Grade 4 or Mastered Super Saiyan; Super Saiyan 3 or Ultimate; Blue Kaioken or Blue Evolution; Mastered Ultra Instinct, Ultra Ego or Beast. Options in a tier share one power level but ask for different lifts (balanced, pull, legs and core, push, arms and shoulders). Earn any one to move on; earn them all if you like.
- **Progress tab**: power over time with numbered form-unlock markers and PR ticks, a milestones list, and a per-exercise lift history.
- **AI muscle lookup (optional)**: paste your own Google Gemini API key (Settings, or in the Add exercise sheet) and type just a name; Gemini fills in primary/secondary/tertiary muscles, per-arm and weight step, and you can edit the result. The key is kept only in this phone's browser storage (not in backups) and is sent only to Google. Model name is editable in Settings (default gemini-3.5-flash-lite).
- **PRs view**: Progress tab, PRs toggle: current record per exercise and every PR with date.
- **Power from volume and load**: a gym session earns 1,000 plus, per set, 200 x (weight / starting weight)^1.5 (ratio capped 0.5-3), before streak/strength multipliers and PR bonuses. Home workout: 1,500.

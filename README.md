# Dynasty Sidekick

Dynasty fantasy football companion for a Sleeper league: rookie draft board, live draft, rosters, standings, lineups, trade values and league history. Static `index.html` plus Vercel serverless functions in `api/`.

## Run locally

```sh
npx vercel dev        # serves index.html and the api/ functions
```

Vercel minifies the inline script at deploy time (`npm run build` = `scripts/build.mjs`: copies the static files into `public/`, the output directory, and minifies the inline script in `public/index.html`); the repo keeps the readable source. Opening `index.html` directly works for the page shell, but the data comes from `/api/*`, so use `vercel dev` (or the deployed site).

Any Sleeper league loads with `?league=<league_id>`. Leagues other than the default skip the Google Sheets data (draft grades, all-time records).

Manager names: the default league shows each owner's real name from `OWNER_NAME_BY_ID` in `index.html`, keyed by Sleeper `user_id`, so team or account renames need no change. For a new owner, add `"<user_id>": "Name"` there; owners not in it fall back to `OWNER_NAME_MERGES` (old team names), then the raw Sleeper name.

## Tests

```sh
npm test              # node --test (Max PF lineup math, owner-name lookup, minify, snapshot base, finish projection + pick tiers, search matching, saved tab + undo)
```

## API functions

| File | What it returns |
|---|---|
| `api/sleeper.js` | Every season in the league chain: users, rosters, drafts, trades, playoff bracket, weekly matchups, traded picks |
| `api/draft-live.js` | Live snapshot of the current rookie draft |
| `api/lineup-data.js` | Weekly projections, current NFL week, scoring settings |
| `api/season-projections.js` | Per-week projected points for every rostered player |
| `api/ktc.js`, `api/ktc-live.js` | KeepTradeCut superflex rookie rankings (archived / live) |
| `api/ktc-dynasty.js` | Live KeepTradeCut values for all players |
| `api/ktc-history.js` | Historical KeepTradeCut values across snapshots |
| `api/flock-live.js` | FlockFantasy expert-average rookie rankings |
| `api/values-history.js` | Weekly value snapshots stored in Redis |
| `api/sheet.js`, `api/alltime.js` | Rookie-draft and all-time history Google Sheets |

## Environment variables (Vercel project settings)

Names only; values live in Vercel, never in the repo.

- `GOOGLE_API_KEY`: Sheets API key for `sheet.js` and `alltime.js`
- `FLOCK_USERNAME` + `FLOCK_PASSWORD`, or `FLOCK_TOKEN`: FlockFantasy login for `flock-live.js`
- `KV_REST_API_URL` + `KV_REST_API_TOKEN` (or the `UPSTASH_REDIS_REST_*` pair): Redis for `values-history.js`

Without a variable, the function that needs it returns a 500 error.

## Other files

- `sheets/leaderboard-sync.gs`: Apps Script that fills the weekly leaderboard sheet from `/api/sleeper` (install steps at the top of the file; not deployed).
- `icon-1024.png`: full-size source art for the app icons (not deployed).

## Playoff odds page (`/playoff-odds`)

Both odds pages share `odds.css` and `odds.js` (one renderer; each page's `index.html` only sets `window.ODDS`: data URL, injury text, bracket note). Static page `playoff-odds/index.html` reading a dated snapshot, `playoff-odds/data.json` (title odds, lines, bracket and every team's projected lineups for weeks 15-17). The numbers come from Gridiron's model in `~/Documents/Fantasy/playoffs-2026` (seeded, so the same data gives the same odds). Refresh:

```sh
cd ~/Documents/Fantasy/playoffs-2026 && python3 pull.py && python3 calib.py   # new Sleeper data
cd - && python3 scripts/playoff-odds-export.py --as-of "Tue Dec 22, 2026 (Arizona)"
npm test && git commit -am "Playoff odds: refresh snapshot"                   # push main to deploy
```

The export also rewrites Gridiron's HTML report and `results.json`. Injury chances (`AV`) and the week-14 notes live in Gridiron's `sim.py`; the model simulates from week 15, so once week 15 is played `sim.py` needs the real results first.

## FCFFL playoff odds page (`/fcffl-playoff-odds`)

Same design for the FCFFL league (1QB, 8 starters, 6 playoff teams, weeks 15-17), reading `fcffl-playoff-odds/data.json`. Model in `~/Documents/Fantasy/playoffs-2026-fcffl` (copy of the Family Dynasty one with the FCFFL seeds, slots and injury chances). Seeding is Family Dynasty's rule (Henry, Dec 15: seeds 1, 3, 5 best record; 2, 4, 6 most points for; each pick from the teams left, record ties on points for; `alt_seeds` in the sim's `bracket.py`, same as `seedStandings` here). League pin: seeds 1-2 get byes, 3v6 and 4v5, week 16 reseeds (1 seed plays the lowest seed left); Sleeper's own bracket has the same games. Refresh:

```sh
cd ~/Documents/Fantasy/playoffs-2026-fcffl && python3 pull.py && python3 calib.py && python3 test_bracket.py
cd - && python3 scripts/fcffl-playoff-odds-export.py --as-of "Tue Dec 22, 2026 (Arizona)"
npm test && git commit -am "FCFFL playoff odds: refresh snapshot"                 # push main to deploy
```

Update `SEED`, `NAME`, `AV` and the week-14 references in that `sim.py` after each round (seeds come from `alt_seeds` over all 12 teams, so nothing to edit by hand; once week 15 is played the sim needs the real results first). Doug and Damon are first names read from the league chat (not in the owner map above).

# Plate — personal food, nutrition & spend tracker

Local-first PWA (plain HTML/CSS/JS modules, no build step, no dependencies). Your weekly routine from
`Weekly_Routine_Tracker.xlsx` is pre-loaded. All data stays on your device (IndexedDB).

Not included, as requested: height, current weight, target weight, monthly food budget (so there is no weight tracker or budget cap — spending is tracked as actual purchases vs. estimated cost).

## Run it
ES modules and service workers need http(s), not `file://`.

    cd plate
    python3 -m http.server 8000      # then open http://localhost:8000

## Install on Android
1. Host the folder over HTTPS (easiest: push to GitHub Pages / Netlify / Cloudflare Pages — static, free).
2. Open the URL in Chrome on your phone, wait for it to load once.
3. Menu (⋮) → **Add to Home screen** / **Install app**. It opens full-screen and works offline.
(On a PC you can also test on your phone via `http://<pc-ip>:8000`, but install/offline needs HTTPS.)

## Backup & restore
Settings → **Export backup** downloads `plate-backup-YYYY-MM-DD.json`. **Import backup** replaces all data on the
device with that file (confirmation required). Back up regularly — browsers can clear site data.

## Pages
Today · Weekly Routine · Food Library · Meal Manager · Spend (Budget & Expenses) · History · Profile & Settings
(bottom bar shows 4 + "More" on phones; sidebar on desktop).

## Storage architecture
IndexedDB database `plate-db` (version 1), one object store per kind of data:

| store | contents |
|---|---|
| `profile` | name, age, calorie/protein targets, currency |
| `foods` | food library — the single source of truth for kcal, protein, price, availability |
| `meals` | meal templates: food items + quantities, alternatives |
| `schedule` | weekly routine slots (day, time, meal, optional per-slot quantity override, notes) |
| `days` | one record per date: completed/skipped meals with **nutrition snapshots**, extra food, frozen targets |
| `purchases` | actual purchases (item, qty, amount, date) — never derived from meals |
| `settings` | flags (seeded, last backup…) |

Key rules: completed food stores its own kcal/protein/cost snapshot, so editing the Food Library or routine never
rewrites history. All writes to a day are serialised, so a meal can't be counted twice. Schema upgrades go in
`js/db.js` (`onupgradeneeded`, bump `DB_VERSION`). When you change app files, bump `CACHE` in `sw.js`.

## Notes on the imported data
Values are the workbook's estimates and are editable. Where the workbook's meal totals don't exactly match its own
Food Reference (e.g. curry bowls, tea, Thursday snack dates), the app computes from foods; the workbook's original
estimate is shown on each Weekly Routine card. Household curry/tea values were derived from the workbook totals and
peanut/peas/oats prices are unset (workbook gave none) — set them in the Food Library to include them in cost.
Alternatives marked "Suggested" are not from your workbook; edit or delete freely.

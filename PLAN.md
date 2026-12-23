# City Rank AI — Plan

This file tracks what has been built and what comes next. Tick items off as they land.

## Phase 0: Starting point (done)

- [x] A single-script weather dashboard for 8 cities, using the Open-Meteo forecast and archive APIs.
- [x] A daily GitHub Actions run that pushes data to a bot branch and deploys to GitHub Pages.

## Phase 1: City ranking v2 (done, 2026-10-14)

### Restructure
- [x] Renamed the repository from `weathertracker-ai` to `city_rank_ai`, then to `city-rank-ai` (2026-12-17). The Python package stays `city_rank/`: import names cannot contain hyphens.
- [x] Replaced `weather_dashboard.py` with the `city_rank/` package: sources, store, catalog, scoring, dashboard and pipeline.
- [x] Every module and function is commented, so the code can be read later without outside context.
- [x] Added CLAUDE.md, SPEC.md and PLAN.md.

### Cities
- [x] Expanded to the 20 largest CMAs.

### Data sources (each one isolated, with per-city failure handling)
- [x] Current weather and 7-day forecast (Open-Meteo).
- [x] Past-year climate metrics and daily chart data (Open-Meteo archive).
- [x] Air quality: 90-day PM2.5 mean and current AQI (Open-Meteo).
- [x] Crime Severity Index (StatCan 35-10-0026-01).
- [x] Unemployment and employment rate (StatCan Labour Force Survey 14-10-0459-01).
- [x] Population and growth (StatCan 17-10-0148-01).
- [x] Two-bedroom rent and rent change (CMHC via StatCan 34-10-0133-01).
- [x] Amenities: parks, healthcare, schools and transit stops (OpenStreetMap / Overpass, with a fallback mirror).
- [x] Rush-hour traffic congestion (TomTom Traffic Flow, key stored as a GitHub secret).

### Pipeline and scoring
- [x] Refresh intervals per source, retrying only the cities that are missing data.
- [x] 0–100 scoring: metric, then category, then weighted overall, with re-weighting when data is missing.

### Website
- [x] Rankings home page with weight sliders (defaults plus visitor adjustments).
- [x] A detail page per city, including the 12-month weather charts.
- [x] Light and dark mode. Every chart has a table equivalent.
- [x] Light/dark toggle button (remembers the choice, otherwise follows the OS) and a layered skyline silhouette background with frosted-glass cards (2026-10-26).

### Automation and fixes
- [x] Workflow runs tests first and restores `data/` from `bot/data`.
  - This fixes a bug in v1, where the observation history was reset on every run.
- [x] pytest suite (offline, no network).

## Phase 2: Next up

- [x] Switched the workflow to hourly runs (2026-10-26). GitHub was starting scheduled runs 2–4 hours late, so Eastern and Atlantic cities never got a rush-hour traffic sample. `bot/data` now stores only `data/`.
- [x] Added the `TOMTOM_API_KEY` secret (2026-10-26). Traffic sampling is live.
- [x] **Compare page** (2026-11-04): any 3 cities side by side, covering every section of the city pages, with shareable URLs.
- [x] **Traffic history** (2026-11-04): readings are kept permanently (previously pruned at 120 days), grouped by local date, weekday name and morning/evening rush. City pages show every sampled day and a Monday–Friday breakdown. This also fixed a bug where evening readings in western cities were filed under the next (UTC) day.
- [x] Data-licence attribution in the site footer (2026-11-04).
- [x] **Reliable rush-hour sampling (code side, 2026-11-04):** budget guards (once per city per hour, 2,200 readings per 24 h) and README setup steps for an external hourly trigger.
- [ ] **Set up the cron-job.org trigger** (owner: README → "Reliable hourly runs"). Until then, GitHub's best-effort schedule runs every ~5–7 hours.
- [x] **GTA split (2026-11-04):** Toronto replaced by its 10 largest municipalities, for 29 cities in total. Population per municipality, crime per police service, jobs and rent from the Toronto CMA (labelled). Oshawa's Safety score now comes from Durham Regional Police.
- [x] **Licence.** MIT, with a README note that the data keeps its providers' licences (2026-11-04).
- [ ] After the first successful run, delete the old `bot/weather-data` branch. It's no longer used.
- [ ] Check the live site after 1–2 days. The rank history and traffic charts need a few runs before they fill in.
- [ ] Add a map view on the home page: city markers colored by overall score.
- [ ] Add a CMHC rental vacancy rate (housing availability). Check that a StatCan table covers all 20 CMAs.
- [ ] Add healthcare access: the "% with a regular healthcare provider" by health region. This needs a mapping from health region to CMA.
- [ ] Add income or affordability, i.e. rent-to-income. This needs a source that covers all 20 CMAs (Census 2021 profile, or the T1FF tables).
- [ ] Weather extremes: count days with poor air quality (AQI > 100) over the year, not just the mean.
- [ ] Show trend arrows in the rankings table (rank change versus 7 days ago, from `history/rankings.csv`).
- [ ] Shareable weight presets in the URL (for example `#safety=8&housing=10`).

### Ranking balance (2026-11-30)
- [x] Fixed the small-city bias. With live data, the correlation between city size and score was −0.39: Milton ranked #1 with an amenities score of 1, and Toronto ranked #22.
  - [x] Amenities default weight 1 → 4 (5% → 17%).
  - [x] Population growth is no longer scored (info only). It mostly rewarded fast-growing suburbs.
  - [x] Amenities data: count bus stops as well (`highway=bus_stop`; St. Catharines showed 77 stops), and add restaurants and cafés, culture, and universities and colleges.
  - [x] Presets: Balanced (the default), Big-city life, Quiet & affordable.
  - Tested and rejected: a "job-market size" category (GTA suburbs inherit Toronto's 3.8M jobs and flood the top) and log-scaled amenity counts (they make the bias worse).
- [x] Added Scarborough as its own GTA entry (part of the City of Toronto: shares Toronto Police crime figures, no population figure).
- [ ] After the deploy, check the live correlation between size and score (it should be about 0 once all cities have the new amenity metrics, which takes 2–3 runs).

### Buttons (2026-12-17)
- [x] One shared button style (`.btn` glass pill, `.btn-primary` solid main action) for every navigation link, action and toggle.
  - [x] "Compare cities", "Compare the top 3", "Compare <city> with other cities" and "All rankings" are buttons with icons.
  - [x] Table toggles are Show/Hide buttons with a chevron (`disclosure()` macro in `templates/macros.html`).
- [x] City pages: new rank-history table (the rank chart had no table equivalent).
- [x] Compare page: "Show … table" buttons under the climate, rank and traffic charts (they had no table equivalent), "City page" buttons, and a "Copy link to this comparison" button.

### Favicon and Copy link (2026-12-23)
- [x] Skyline-logo favicon (SVG + ICO + Apple touch icon), drawn by `scripts/draw_favicon.py`.
- [x] "Copy link" button in the top-right corner of every page (`static/share.js`). It replaces the compare page's own copy button; the compare URL now always holds the three cities.

## Phase 3: Later / ideas

- [ ] AI-written daily summary of rank changes. The user decided against this for now; it would need an Anthropic API key secret.
- [ ] French version of the site.
- [ ] More cities (all 41 CMAs). Several StatCan tables don't cover the smaller ones.
- [ ] Data-quality alerts: open a GitHub issue automatically when a source fails 3 runs in a row.

## Decisions log

| Date | Decision | Why |
|---|---|---|
| 2026-10-14 | 20 largest CMAs | A good balance of coverage and data availability. |
| 2026-10-14 | TomTom free tier for traffic | The only practical live congestion source. It fits the free quota with rush-hour-only sampling. |
| 2026-10-14 | Free-key APIs allowed | Keys are stored as GitHub secrets. |
| 2026-10-14 | Default weights plus visitor sliders | One clear default ranking, while staying personalizable. |
| 2026-10-14 | No AI features yet | Keep v2 focused on data. |
| 2026-10-14 | Data on the `bot/data` branch | Keeps `main` history clean; the workflow restores it on each run. |
| 2026-10-14 | Rankings page plus one page per city | Keeps pages small; per-city weather charts live on the city pages. |
| 2026-10-14 | Min-max scaling | Easy to explain ("best = 100, worst = 0"). Can be revisited if outliers dominate. |
| 2026-10-26 | Hourly workflow runs | Scheduled runs started 2–4 h late and missed rush hour. Hourly runs catch every city; Actions minutes are free for public repos. |
| 2026-11-30 | Amenities weight 4, growth unscored, presets | Removes the small-city bias (size↔score correlation −0.39 → ~0) while letting visitors choose their own lifestyle. |
| 2026-11-30 | Add Scarborough | Owner's request. It shares Toronto Police crime figures and has no population estimate. |
| 2026-11-04 | Split Toronto into 10 GTA cities in the main ranking | Owner's choice. Jobs and rent stay CMA-level (no municipal data), so GTA cities tie on those. |
| 2026-11-04 | External hourly trigger (cron-job.org) | GitHub's schedule runs only every ~5–7 h; traffic needs every rush hour. All free. |
| 2026-11-04 | Keep every traffic reading | The owner wants the accumulated history. Growth is a few MB per year. |
| 2026-11-04 | Compare page uses monthly climate | Embedding all 20 cities' daily data would make the page several MB. |
| 2026-10-14 | No income metric | The StatCan CMA income table covers only 8 of the 20 cities. |

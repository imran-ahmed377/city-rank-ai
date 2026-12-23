# CLAUDE.md

Guidance for Claude Code (and humans) working in this repository.

## What this project is

**City Rank AI** ranks 30 Canadian cities (the largest metro areas, with Toronto split into 10 GTA municipalities plus Scarborough) on living standards:
safety, jobs, housing cost, climate, air quality, traffic and amenities. All
data comes from public APIs.

A GitHub Actions workflow runs every hour. Each run fetches data, re-scores the
cities and publishes a static site to GitHub Pages.

- `SPEC.md` is the authoritative description of the behaviour.
- `PLAN.md` tracks progress and next steps. Update it when you finish or add work.

## Commands

```bash
python -m venv .venv && .venv/bin/pip install -r requirements.txt

.venv/bin/python -m pytest -q                 # run tests (offline, ~1 s)
.venv/bin/python -m city_rank                 # normal run: fetch what's stale, score, render docs/
.venv/bin/python -m city_rank --no-fetch      # re-score + re-render only (fast; use when editing templates/CSS)
.venv/bin/python -m city_rank --only crime    # force-run one or more sources (comma-separated)
.venv/bin/python -m city_rank --force         # refetch everything (amenities alone takes several minutes)
.venv/bin/python scripts/check_statcan_ids.py # verify StatCan member IDs against live metadata
.venv/bin/python scripts/draw_skyline.py      # regenerate templates/skyline.svg (background art)
.venv/bin/python scripts/draw_favicon.py      # regenerate the favicons in city_rank/static/ (needs: .venv/bin/pip install pillow)
```

To view the site, open `docs/index.html` in a browser. It works from disk.

Traffic needs `TOMTOM_API_KEY` in the environment. Add `TRAFFIC_FORCE=1` to sample outside rush hour.

## Architecture

```
city_rank/
  cities.py        the 20 cities (slug, name, CMA, province, downtown lat/lon, timezone)
  catalog.py       CATEGORIES (weights) + METRICS (label, unit, category, direction, source)
  sources/         one module per API; each exposes SOURCE = Source(name, ttl_hours, fetch, title, url)
    base.py        Source dataclass, metric_row(), for_each_city() (per-city failure isolation)
    statcan.py     shared StatCan WDS client (coordinates, parsing, pct_change)
    weather.py climate.py air_quality.py crime.py jobs.py population.py housing.py amenities.py traffic.py
  store.py         Store(root): metrics/<source>.csv (merge), history/*.csv (append), JSON
  scoring.py       metric score (min-max) -> category mean -> weighted overall + rank
  pipeline.py      CLI + orchestration (refresh intervals, retry missing cities, run_status.json)
  dashboard.py     builds template contexts; render_site() writes docs/
  templates/       Jinja2: base.html, index.html, city.html, compare.html; macros.html (icons, Show/Hide table toggle);
                   skyline.svg (generated background art)
  static/          style.css (color tokens, light/dark), theme.js (theme button), share.js (Copy link button),
                   rankings.js (sliders), charts.js (shared Plotly helpers), city.js (city charts),
                   compare.js (3-city comparison); favicon.svg/.ico + apple-touch-icon.png (generated)
tests/             pytest, offline; synthetic data + tmp_path
.github/workflows/city-rank.yml
```

**Data flow:**
1. Each `source.fetch(session, cities, store)` returns tidy rows: `city, metric, value, period`.
2. The pipeline stamps `source` and `fetched_at` on them and calls `store.save_metrics`.
3. `build_rankings(store.load_all_metrics())` scores the cities.
4. `render_site()` writes the website.

Generated folders are git-ignored on `main`:

- `data/` is the fetched and accumulated data. The workflow keeps it on the `bot/data` branch and restores it before each run.
- `docs/` is the built site, deployed to GitHub Pages as an artifact.

## Conventions

- **Comment every chunk of code.** The owner reads the code later to understand it. Every module starts with a docstring explaining what it does, where its data comes from, and any caveats. Every function has a docstring. Non-obvious blocks get a short comment explaining *why*.
- **Missing data means no row**, never an empty value (`rows_to_frame` drops NaN). Scoring treats absent rows as "no data" and re-weights.
- **Metric metadata lives only in `catalog.py`.** Sources produce values keyed by metric `key`.
- **Every source must isolate failures.** Use `for_each_city` for per-city APIs. Never let one city or one source crash the run.
- **Keep the scoring formula in sync** between `scoring.score_overall` and `static/rankings.js` `overallScore`.
- **Charts:** a single y-axis per chart (rain and snow get separate charts), colors from the CSS tokens, and a table equivalent for every chart.
- **Buttons:** anything you can press uses `.btn` (`.btn-primary` for a view's one main action). Put a chart's table behind a Show/Hide toggle: `disclosure()` in `templates/macros.html`, or `disclosure()` in `compare.js`.
- **Never log API keys.** `traffic.fetch_point` raises its own error so requests' message, which contains the URL and the key, never reaches the logs.
- Tests must not use the network.

## How to add a new data source

1. Create `city_rank/sources/<name>.py` with a module docstring, `fetch(session, cities, store) -> DataFrame`, and `SOURCE = Source(...)`. Pick `ttl_hours` to match how often the data really changes.
2. Register it in `city_rank/sources/__init__.py` `ALL_SOURCES`.
3. Add its metrics to `catalog.py`. Give each a `category` and direction to rank it, or `category=None` for info-only.
4. Add parsing tests in `tests/test_sources.py`.
5. Update `SPEC.md` §3 and `PLAN.md`.

## Gotchas

- **StatCan member IDs** are hard-coded per table (`GEO_IDS` in crime/jobs/population/housing). They were verified against `getCubeMetadata`. Re-run `scripts/check_statcan_ids.py` if values look wrong.
- **StatCan's WDS returns results out of order.** Always match them by the coordinate it echoes back.
- **Oshawa has no Crime Severity Index** (Durham Regional Police). Its missing Safety score is expected.
- **The main Overpass server often returns 504.** `amenities.py` falls back to the Kumi mirror, and the pipeline retries only the missing cities on later runs.
- **Traffic only samples during local weekday rush hours.** A manual run at midday adds no samples unless `TRAFFIC_FORCE=1`.
- **The workflow runs hourly on purpose.** GitHub starts scheduled runs 2–4 hours late, so fixed rush-hour times missed most cities. Don't reduce the schedule without a different way to catch every city's rush hour.
- **`bot/data` holds only `data/`.** The site is rebuilt each run and deployed straight to Pages.
- **Traffic history is never pruned**, and summaries use each city's *local* time (`traffic.with_local_time`). Don't group by the UTC date: a Vancouver evening reading is already the next day in UTC.
- **The compare page reuses the city-page contexts** (`build_compare_context`). If you add a metric or a city-page field, it shows up in both. Climate on the compare page is monthly, to keep `compare.html` small (all 20 cities are embedded).
- **GitHub runs the hourly schedule only every ~5–7 hours** (best-effort scheduling). The real hourly trigger is external (cron-job.org → `workflow_dispatch`, see README). `traffic.take_samples` skips cities sampled in the last 45 minutes and stops at 2,200 readings per 24 h, so extra runs are safe.
- **GTA cities use mixed data levels.** Population comes from the municipality (CSD table) and crime from the police service (`crime.POLICE_SERVICES`). Jobs and rent use the Toronto CMA (`GEO_IDS.update({slug: ... for slug in GTA_SLUGS})`), labelled via `cities.metro_period`. Each StatCan module lists its mappings in `STATCAN_TABLES`, which `scripts/check_statcan_ids.py` verifies.
- **Several cities can share one StatCan series.** `statcan.fetch_series` requests each distinct coordinate once and fans the result out to every key.
- **Amenities has a 20-minute time budget per run** and processes cities stalest-first. Cities not reached keep their old values and go first next time.
- **Scarborough is not a municipality** (part of the City of Toronto since 1998). It has its own location-based data, but shares Toronto Police crime figures and has no population (`population.NOT_PUBLISHED`). "Toronto" includes it.
- **"Missing" means missing any expected metric.** `store.cities_missing(..., metrics)` is fed the catalog's metric keys per source, so adding a metric to a source makes existing cities refetch on the next runs. A metric that can never exist for a city (Scarborough's population) is retried every run, so keep such cases to cheap sources.
- **Changing default weights?** Bump the localStorage key in `static/rankings.js` (`city-rank-weights-vN`), or returning visitors keep their old saved weights. Keep `PRESETS[0]` ("balanced") equal to the category defaults (a test checks this).

# City Rank AI — Specification

## 1. Purpose

Rank Canada's largest cities on **living standards** using only
public data, and publish the result as a static website that updates itself
every hour through GitHub Actions.

The ranking must be:

- **Transparent.** Every score can be traced back to a raw value, its reference period and its source.
- **Adjustable.** Visitors can change how much each category counts.
- **Robust.** One broken API never stops the update. The site always shows the newest data that could be obtained.

## 2. Cities in scope

30 places, defined in `city_rank/cities.py`: the 20 largest census metropolitan
areas (CMAs) by 2021 Census population, with the Toronto CMA split into its ten
largest municipalities (since 2026-11-04) plus Scarborough (since 2026-11-30).

- **GTA (11):** Toronto, Scarborough, Mississauga, Brampton, Markham, Vaughan, Oakville, Richmond Hill, Milton, Ajax, Pickering.
- **Other metro areas (19):** Montréal, Vancouver, Ottawa–Gatineau, Calgary, Edmonton, Québec, Winnipeg, Hamilton, Kitchener–Cambridge–Waterloo, London, Halifax, St. Catharines–Niagara, Windsor, Oshawa, Victoria, Saskatoon, Regina, Sherbrooke, Kelowna.

Each city has two location roles:

- **Its statistical area** for StatCan statistics: the whole CMA for metro areas; for GTA cities, the most local level each table offers (see below).
- **A downtown point** (latitude/longitude) for weather, air quality, amenities and traffic sampling. Every GTA city has its own point.

**Data level for GTA cities**

| Data | Level used |
|---|---|
| Weather, climate, air quality, amenities, traffic | The city's own location |
| Population and growth | The municipality (StatCan 17-10-0155-01) |
| Crime | Its police service (StatCan 35-10-0188-01): Toronto Police; Peel (Mississauga, Brampton); York (Markham, Vaughan, Richmond Hill); Halton (Oakville, Milton); Durham (Ajax, Pickering) |
| Jobs, rent | The whole Toronto CMA. StatCan publishes these only per CMA (Milton's own rent series exists but is empty). Shown with the note "Toronto metro". |

**Scarborough** has been part of the City of Toronto since the 1998 amalgamation, so
StatCan publishes no figures for it on its own, and "Toronto" (the whole City of
Toronto) already includes it. It gets its own location-based data (point:
Scarborough Town Centre), the Toronto Police Service crime index, Toronto-metro
jobs and rent, and no population figure (`population.NOT_PUBLISHED`).

Cities that share a value tie on that metric. History note: before 2026-11-04, the
`toronto` slug meant the whole Toronto CMA, ranked out of 20, so Toronto's rank
history changes meaning on that date.

## 3. Categories, metrics and sources

Default weights are importance levels from 0 to 10. The percentage is each weight's share of the default total of 23. (Changed on 2026-11-30: Amenities went from 1 to 4, because at 5% big cities' main advantage barely counted and the ranking favoured small places.)

| Category | Default weight | Metric (direction) | Source | Source refresh | Our refresh |
|---|---|---|---|---|---|
| Safety | 4 (17%) | Crime Severity Index (↓), Violent CSI (↓) | StatCan 35-10-0026-01 (CMAs), 35-10-0188-01 (Ontario police services) | yearly | weekly check |
| Jobs & economy | 4 (17%) | Unemployment rate (↓), Employment rate (↑) | StatCan 14-10-0459-01 | monthly | daily |
| Housing cost | 4 (17%) | Average 2-bedroom rent (↓), Rent change % per year (↓) | CMHC via StatCan 34-10-0133-01 | yearly (October survey) | weekly check |
| Climate | 3 (13%) | Days below −20 °C (↓), Days above 30 °C (↓), Snowfall (↓), Wet days ≥1 mm (↓), Sunshine hours (↑) | Open-Meteo archive, past 365 days | daily | every 12 h |
| Air quality | 2 (9%) | PM2.5 90-day mean (↓) | Open-Meteo Air Quality API | hourly | every 6 h |
| Traffic | 2 (9%) | Rush-hour congestion %, 30-day mean (↓) | TomTom Traffic Flow API (free key) | live | every run (hourly) |
| Amenities | 4 (17%) | Within 10 km of downtown (↑): parks; hospitals/clinics; schools; transit stops (bus stops + platforms); restaurants, cafés, bars; culture (libraries, museums, galleries, theatres, arts centres, cinemas); universities and colleges | OpenStreetMap via Overpass | live | weekly (spread over 2–3 runs) |

**Info-only metrics** are shown on city pages but not scored:

- Population, and population growth (StatCan 17-10-0148-01 / 17-10-0155-01). Growth was scored under Jobs & economy until 2026-11-30; it was dropped because it mostly rewarded fast-growing suburbs.
- Average temperature
- Current US AQI
- Current temperature, humidity, wind, precipitation and conditions
- Number of traffic samples

**Oshawa crime:** StatCan publishes no CMA-level Crime Severity Index for Oshawa, so the Durham Regional Police index is used (labelled as such). Durham also covers Whitby, Clarington, Ajax and Pickering.

### 3.1 Traffic sampling

- **Sample points:** 9 per city, the downtown centre plus 8 compass points 4 km away. TomTom snaps each point to the nearest major road segment.
- **When:** a city is sampled only during its local weekday rush hours, 07:00–09:59 and 16:00–18:59.
- **Schedule:** an external cron (cron-job.org) triggers the workflow every hour through the `workflow_dispatch` API. GitHub's own hourly schedule stays as a backup, but in practice GitHub runs it only every ~5–7 hours. With reliable hourly runs, each city is sampled up to 3 times in each rush window.
- **Guards:** a city sampled in the last 45 minutes is skipped, so overlapping triggers never double-sample. No new requests are made once 2,200 readings were taken in the last 24 hours.
- **Per reading:** congestion % = (1 − current speed ÷ free-flow speed) × 100, clipped at 0.
- **Excluded readings:** closed roads and readings with TomTom confidence below 0.5.
- **The metric:** the mean of all valid readings over the last 30 days.
- **History:** every raw reading is kept permanently (no pruning). City pages summarise the whole history by the city's *local* date and weekday, split into morning and evening rush.
- **Budget:** at most about 1,620 requests a day (30 cities × 6 rush-hour runs × 9 points), against TomTom's free limit of 2,500. The 2,200 cap is a hard stop below the limit.

## 4. Scoring

This is implemented in `city_rank/scoring.py`. Step 3 is mirrored in `city_rank/static/rankings.js`.

### 4.1 Metric score (0–100)

The score uses min-max scaling across the 20 cities:

```
score = (value − min) / (max − min) × 100
if lower is better: score = 100 − score
if max == min:      score = 50 for every city
```

### 4.2 Category score

A category score is the mean of that category's metric scores, skipping missing metrics. If a city has no metrics in a category, that category is "no data" for that city.

### 4.3 Overall score

The overall score is the weighted mean of the category scores. If a city has no data for a category, that category's weight is dropped for that city:

```
overall  = Σ (category_score × weight) / Σ weight      (over categories the city has data for)
coverage = Σ weight (available) / Σ weight (all categories with weight > 0)
rank     = position by overall, ties share the better rank (1, 2, 2, 4…)
```

When coverage is below 100%, the page shows a "Partial data" label.

Scores are **relative**: 100 means the best of the 20 cities, not perfect.

## 5. Data storage

The `data/` folder is not committed to `main`. It lives on the `bot/data` branch, and each run restores it before fetching.

```
data/
  metrics/<source>.csv           latest tidy rows: city, metric, value, period, source, fetched_at
  history/weather_observations.csv   current conditions, one row per city per run (kept forever)
  history/traffic_samples.csv        raw TomTom readings (kept permanently)
  history/rankings.csv               overall score + rank per city per UTC date
  weather/daily_365.csv              daily climate table for charts
  weather/forecast.csv               next 7 days per city
  run_status.json                    outcome of each source on the last full run
```

**Merge rule:** new rows replace stored rows for the same (city, metric). Rows that were not refetched are kept, so a city whose request failed keeps its last known value.

## 6. Pipeline behaviour

The entry point is `python -m city_rank`. For each source:

1. **Fresh and complete** (data younger than its refresh interval, every city has every metric the catalog expects from that source): skip. State `cached`.
2. **Fresh but some cities lack data** (no rows, or a metric missing, e.g. one added to the catalog later): fetch only those cities. State `cached`, or `updated` if new rows arrived.
3. **Otherwise:** fetch all cities. State `updated`, `empty` or `failed`.
4. **Failures:** if one city fails, the error is logged and the other cities continue. If every city fails, or the source raises an error, the state is `failed` and the stored data is kept.

After fetching, the pipeline:

1. scores the cities,
2. appends today's ranks to `history/rankings.csv`,
3. renders `docs/`.

The process exits with a non-zero code only if no city can be scored at all.

CLI flags:

| Flag | Effect |
|---|---|
| `--force` | Ignore refresh intervals and refetch every source. |
| `--only a,b` | Run only the named sources, forced. |
| `--no-fetch` | Re-score and re-render from stored data. |
| `--log-level` | Set logging verbosity. |

Environment variables:

| Variable | Effect |
|---|---|
| `TOMTOM_API_KEY` | Enables traffic sampling. |
| `TRAFFIC_FORCE=1` | Sample traffic outside rush hour (for testing). |
| `CITY_RANK_DATA_DIR` | Override the data folder. |
| `CITY_RANK_DOCS_DIR` | Override the docs (website) folder. |

## 7. Website

The site is static, generated with Jinja2 into `docs/`, and served by GitHub Pages.

**`index.html`**
- Weight presets: one-click buttons that set all sliders: **Balanced** (the default ranking), **Big-city life** (amenities 10, jobs 7, safety 4, rent/climate/air 2, traffic 1) and **Quiet & affordable** (safety 8, rent 8, traffic 6, air 5, climate 3, jobs 3, amenities 1). Defined in `catalog.PRESETS`. The active preset is shown as a pressed button with a check mark; any other combination is shown as "Custom weights".
- Priority sliders (0–10 per category). Visitors' settings are saved in the browser's localStorage under `city-rank-weights-v2`. The key changed with the 2026-11-30 default weights, so old saved weights are ignored.
- Rankings table: rank, city, overall score bar, and the 7 category scores. It is rendered server-side with the default weights, and JavaScript re-sorts it when sliders move.
- A methodology section.
- A data-sources table showing each source's state on the last run.

**`city/<slug>.html`**
- Rank and overall score, plus category score bars with the city's rank in each category.
- "Right now" tiles (weather and AQI) and a 7-day forecast.
- Charts (Plotly 2.35.2 from cdn.plot.ly): rank over time, daily high/low temperature, daily rain, daily snowfall, rush-hour congestion for every sampled day (morning and evening series, weekday name on hover), and average congestion by weekday (Monday–Friday).
- A "Compare <city> with other cities" button (the page's main action, next to the title) opening the compare page with this city pre-selected.
- Table equivalents of the charts behind Show/Hide buttons: rank history (newest day first), monthly climate, traffic weekday averages and every traffic day. A table of every metric, with value, score, period and source.

**`compare.html`**
- Three city pickers side by side, sticky at the top while scrolling (Apple-style "compare models" layout). The selection is kept in the URL hash (`#toronto,calgary,halifax`), so a comparison can be bookmarked or shared. Picking a city that is already shown swaps the two columns. The pickers are custom glass dropdowns (not native `<select>`s, whose open list can't be styled), with full keyboard support: arrows, Home/End, Enter, Escape and type-to-jump.
- Defaults: cities from the URL hash, filled up with the top-ranked cities. The hash is written on the first load too, so the top-bar "Copy link" button always copies the current comparison.
- Sections, each a row-per-measure grid with one column per city: overview (rank, score, population), category scores, right now, 7-day forecast, climate (monthly charts plus key numbers), rank over time, rush-hour traffic (30-day value plus weekday chart), and every metric grouped by category.
- "Best" marks the strongest of the three on each scored measure (only when at least two cities have data and the values differ).
- Under each chart row a "Show … table" button reveals the same numbers as one table, with a column group per city (monthly climate, rank history, traffic by weekday). An open table stays open when the cities change.
- Charts are small multiples with the same axis range in all three columns. Climate is monthly here (not daily) to keep the page light; it embeds a compact summary of all 20 cities.
- Entry points (all buttons): "Compare cities" in the home page top bar, "Compare the top 3" above the rankings (follows the sliders), and "Compare <city> with other cities" on each city page.

**Chart rules**
- Charts follow the light/dark color tokens in `style.css`.
- A "Copy link" button in the top-right corner of every page copies the page's address (falls back to a prompt showing the link). It confirms with "Link copied", a check mark and green for 2 seconds; on phones it shows only its icon.
- A button at the top of every page switches light/dark. The choice is saved in localStorage; with no saved choice the site follows the OS setting.
- A decorative skyline silhouette sits fixed at the bottom of the window: three grey layers, the CN Tower, a Ferris wheel and a faded reflection. It is generated by `scripts/draw_skyline.py` into `templates/skyline.svg` and coloured by the `--city-far/mid/near` tokens.
- Buttons: everything you can press looks like a button. `.btn` is a glass pill with an optional icon, used for navigation links (`<a>`: "All rankings", "Compare cities"), actions (`<button>`: theme, Copy link) and Show/Hide table toggles (`<summary>` of a native `<details>`, so they work without JavaScript). `.btn-primary` is the solid version for a view's main action; its text contrast is above 6:1 in both themes.
- Cards, tiles and buttons are frosted glass (translucent fill + backdrop blur + bright rim). They fall back to solid `--surface` when the browser can't blur or the visitor prefers reduced transparency.
- Every chart has a single y-axis.
- Every chart has a table or text equivalent on the page.
- Each page embeds the data it needs, so pages also work when opened from disk.
- Favicon: the site logo, a blue rounded tile with a white skyline (CN Tower, Ferris wheel, two building rows and a reflection, echoing the background art). `scripts/draw_favicon.py` draws it as `favicon.svg`, `favicon.ico` (16/32/48 px) and `apple-touch-icon.png` (180 px) in `city_rank/static/`.
- The footer carries the attribution the data licences require (Statistics Canada, Open-Meteo, OpenStreetMap, TomTom).

## 8. Automation

The workflow is `.github/workflows/city-rank.yml`.

**Triggers:** a push to `main`; an hourly external trigger (cron-job.org → `workflow_dispatch` API); GitHub's own hourly schedule as a backup; and manual dispatch. Manual runs accept `only` (comma-separated sources to refetch) and `force` inputs.

**Steps:**
1. Install dependencies.
2. Run `pytest`.
3. Restore `data/` from `bot/data`.
4. Run the pipeline.
5. Push `data/` to `bot/data`.
6. Deploy `docs/` to Pages.

Runs are serialized, so two runs never write to the data branch at the same time.

**Secrets:** `TOMTOM_API_KEY`.

## 9. Non-goals (for now)

- AI or LLM-generated summaries.
- Cities beyond the 20 largest CMAs.
- French-language site.
- Per-neighbourhood scores.
- Income or cost-of-living indices. StatCan's income tables cover only 8 of the 20 CMAs.

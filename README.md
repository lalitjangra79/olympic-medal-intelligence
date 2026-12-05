# Olympic Medal Intelligence

An end-to-end sports-analytics project: a data pipeline that validates and aggregates Olympic medal
results, and a React dashboard that lets you explore them by season, era, region and discipline.

The build targets the skills analytics teams screen for: ETL and data quality, metric definition,
comparative analysis, and turning numbers into a readable narrative.

## Quick start

```bash
npm install
npm run data      # rebuild the dataset (auto-detects the real CSV, else uses the sample)
npm run dev       # http://127.0.0.1:5173
npm run build     # typecheck + production bundle
```

## Use the real Kaggle data

1. Download **“120 years of Olympic history: athletes and results”** from Kaggle
   (`kaggle.com/datasets/heesoo37/120-years-of-olympic-history-athletes-and-results`) and unzip it.
2. Put `athlete_events.csv` here — the filename must be exact:

   ```
   data/raw/athlete_events.csv
   ```

3. Run:

   ```bash
   npm run data
   ```

   The pipeline detects the file automatically. To be explicit, `npm run data:real` fails with
   instructions when the file is missing, and `npm run data:model` regenerates the offline sample.

The loader validates the Kaggle schema (`ID, Name, Sex, Age, Height, Weight, Team, NOC, Games, Year,
Season, City, Sport, Event, Medal`), keeps only medal rows, and collapses team-sport duplicates
(every squad member has his or her own row) to **one medal per NOC per event** — the way published
medal tables count team medals. It then writes the normalised table to
`data/raw/olympic_medals_raw.csv`, and stages 2 and 3 aggregate it exactly as before.

The Kaggle file has no region or host columns, so the loader tags NOCs with a continent from a
built-in `NOC → region` table (unknown codes become “Other”) and each edition with its host NOC from
a built-in edition table. Historical NOCs (URS, GDR, FRG, TCH, YUG, EUN, ANZ, …) are kept as their
own entities, so the medal table matches how results were recorded at the time.

On the full file expect roughly 271k athlete rows, of which only the medal rows survive, collapsing to a
few thousand NOC-event rows across 1896–2016 (the dataset’s range). The exact counts are printed by
the pipeline and shown in the dashboard footer. `data/raw/athlete_events.csv` is gitignored because
of its size; the derived `src/data/*.json` is committed.

### Offline fallback

With no `athlete_events.csv`, `npm run data` regenerates a seeded **modelled sample** so the project
runs anywhere. It reproduces the shape of Olympic results (US-led Summer table, Nordic Winter
strength, host surges, rising programmes) but it is not the official medal table. The dashboard
labels the active source in the hero pill and the methodology footer.

## What the dashboard answers

| Panel | Question it answers |
| --- | --- |
| KPI row | How big is the slice, and who leads it? |
| Medal table | Who wins, at what medal mix, and how concentrated is the haul? |
| Nation spotlight | What is one nation's record and which disciplines carry it? |
| Gold trend | How has a programme's output changed edition by edition? |
| Discipline strongholds | Who owns each discipline since 2004? |
| Host advantage | How much does hosting lift a nation's gold count? |
| Medals by decade | When did each nation's medal volume peak? |
| Findings | Four computed headlines: host lift, concentration, fastest riser, dominant programme |

Every figure reacts to the filter bar (season, start year, region, discipline). The medal table is
sortable and searchable; clicking a nation drives the spotlight and adds it to the trend chart.

## Architecture

```
data/raw/athlete_events.csv       Kaggle source (optional, gitignored)
data/raw/olympic_medals_raw.csv   normalised rows (year, season, city, host, sport, NOC, name, region, G/S/B)
scripts/athlete-events.mjs        CSV parser, validator and team-medal collapse for the Kaggle file
scripts/pipeline.mjs              source selection + stages 2–3 (validate, aggregate)
src/data/olympic.json             validated results + dimension tables (client payload)
src/data/insights.json            derived metrics computed at build time
src/lib/analytics.ts              filtering, aggregation and view models
src/components/*                  dashboard panels (hand-built SVG charts, no chart dependency)
```

### Pipeline stages

1. **Load** (`athlete-events.mjs`, real path only) — RFC-4180 CSV parsing (quotes, CRLF, BOM),
   schema check, per-row validation, medal-only filtering, team-row collapse, region and host lookup.
2. **Validate** — re-checks the normalised file: year and season ranges, NOC shape, discipline,
   non-negative integer counts, duplicate `(year, season, sport, NOC)` keys, and reports a quality
   summary.
3. **Aggregate** — builds dimension tables from the data itself and computes host-lift baselines,
   top-five gold concentration (plus HHI), rising-nation multiples, discipline gold shares and
   all-time ranks.

Stages 2 and 3 are source-agnostic: only the loader knows the input was athlete-level.

## Metric definitions

- **Gold share** — a nation's golds ÷ total golds in the current filter.
- **Host lift** — golds won by the host nation at a home Games ÷ that nation's average golds per
  edition in the same season when not hosting.
- **Top-five concentration** — golds won by the five most successful nations ÷ all golds in an
  edition (a higher value means a more top-heavy Games).
- **Rising nation** — golds per edition in 2008–2024 ÷ golds per edition in 1992–2007.
- **Discipline stronghold** — the leading nation's share of a discipline's golds since 2004,
  shown only for disciplines with at least 40 golds in the window.

## Notes and limitations

- One medal per NOC per event merges the rare case of two bronze medallists from the same NOC in
  one individual event (e.g. boxing) into a single bronze. This is a deliberate trade-off that
  keeps team sports correct; official tables count those as two.
- Kaggle’s dataset ends in 2016. The dashboard adapts its year range and decade heatmap to whatever
  editions are in the data, so a newer extract with 2018–2024 will simply extend the charts.
- “Art Competitions”, “Alpinism” and other discontinued medal disciplines are kept because they are
  real medal events in the source.

## Stack

React 19, TypeScript, Vite. Charts are hand-written SVG; there is no charting or UI dependency.

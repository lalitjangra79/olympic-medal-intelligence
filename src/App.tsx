import { useMemo, useState } from 'react'
import {
  ALL_YEARS,
  buildDashboard,
  data,
  editionsFor,
  insights,
  numberFormat,
  rankOf,
  sportsFor,
  sportsForSeason,
  type Filter,
} from './lib/analytics'
import { FilterBar } from './components/FilterBar'
import { KpiRow } from './components/KpiRow'
import { MedalTable } from './components/MedalTable'
import { TrendChart } from './components/TrendChart'
import { Spotlight } from './components/Spotlight'
import { DisciplinePanel } from './components/DisciplinePanel'
import { HostPanel } from './components/HostPanel'
import { HeatmapPanel } from './components/HeatmapPanel'
import { InsightStrip } from './components/InsightStrip'

const INITIAL: Filter = { season: 'All', from: 1896, region: 'All', sport: 'All' }

export default function App() {
  const [filter, setFilter] = useState<Filter>(INITIAL)
  const [selected, setSelected] = useState<number | null>(null)

  const real = data.source === 'real'
  const firstGame = data.games[0]
  const lastGame = data.games[data.games.length - 1]

  const sports = useMemo(() => sportsForSeason(filter.season), [filter.season])
  const dash = useMemo(() => buildDashboard(filter, selected), [filter, selected])

  const update = (next: Partial<Filter>) => setFilter((f) => ({ ...f, ...next }))

  const selectedCountry = selected !== null ? dash.table.find((t) => t.ci === selected) : undefined
  const focus = selectedCountry ?? dash.table[0] ?? null
  const focusSports = focus ? sportsFor(dash.rows, focus.ci) : []
  const focusEditions = focus ? editionsFor(dash.rows, focus.ci) : 0
  const focusRank = focus ? rankOf(dash.table, focus.ci) : 0

  const scope = [
    filter.season === 'All' ? 'all seasons' : filter.season.toLowerCase(),
    filter.region === 'All' ? null : filter.region,
    filter.sport === 'All' ? null : filter.sport,
    filter.from > 1896 ? `since ${filter.from}` : null,
  ]
    .filter(Boolean)
    .join(' · ')

  return (
    <div className="shell">
      <header className="hero">
        <div className="hero-copy">
          <p className="eyebrow">Sports analytics portfolio · end-to-end project</p>
          <h1>
            Olympic medal <em>intelligence</em>
          </h1>
          <p className="lede">
            {insights.totals.editions} Games editions, {insights.totals.sports} disciplines and{' '}
            {insights.totals.nations} nations — from {firstGame?.city} {firstGame?.year} to {lastGame?.city}{' '}
            {lastGame?.year} — in one filterable view of {numberFormat.format(insights.totals.medals)} medals.
          </p>
        </div>

        <aside className="hero-meta">
          <span className="pill">
            {real ? 'Real results · Kaggle athlete_events' : 'Modelled sample · 1896–2024'}
          </span>
          <dl>
            <div>
              <dt>Editions</dt>
              <dd>{insights.totals.editions}</dd>
            </div>
            <div>
              <dt>NOCs with medals</dt>
              <dd>{insights.totals.nations}</dd>
            </div>
            <div>
              <dt>Pipeline run</dt>
              <dd>{data.generatedAt}</dd>
            </div>
          </dl>
        </aside>
      </header>

      <FilterBar
        filter={filter}
        years={ALL_YEARS}
        sports={sports}
        regions={data.regions}
        onChange={update}
        onReset={() => {
          setFilter(INITIAL)
          setSelected(null)
        }}
      />

      <KpiRow kpis={dash.kpis} />

      <div className="grid">
        <MedalTable
          table={dash.table}
          selected={selectedCountry ? selectedCountry.ci : null}
          onSelect={(ci) => setSelected((current) => (current === ci ? null : ci))}
        />

        <Spotlight
          country={focus}
          sports={focusSports}
          editions={focusEditions}
          rank={focusRank}
          mode={selectedCountry ? 'selected' : 'leader'}
        />

        <TrendChart editions={dash.editions} series={dash.series} scope={scope} />

        <DisciplinePanel items={insights.sportDominance} />

        <HostPanel items={insights.hostLift} average={insights.avgHostLift} />

        <HeatmapPanel heat={dash.heat} />
      </div>

      <InsightStrip insights={insights} />

      <footer className="method">
        <h2>Methodology &amp; data provenance</h2>
        <p>
          {real
            ? 'A four-stage pipeline builds everything on screen: the loader parses Kaggle athlete rows, validates them and collapses each squad to one medal per NOC per event; a second validation pass enforces types, ranges and uniqueness; and an aggregation stage derives the medal table, host-lift baselines, concentration indexes and discipline shares.'
            : 'A three-stage pipeline builds everything on screen: a seeded generator writes raw event results, a validation stage enforces types, ranges, known NOCs and disciplines and removes duplicates, and an aggregation stage derives the medal table, host-lift baselines, concentration indexes and discipline shares.'}
        </p>
        <ul>
          <li>
            <strong>
              {numberFormat.format(
                real ? insights.quality.athleteRows ?? insights.quality.rawRows : insights.quality.rawRows,
              )}
            </strong>{' '}
            {real ? 'athlete rows read' : 'raw rows'}
          </li>
          <li>
            <strong>{numberFormat.format(insights.quality.keptRows)}</strong> NOC-event rows validated
          </li>
          {real && insights.quality.dedupedRows ? (
            <li>
              <strong>{numberFormat.format(insights.quality.dedupedRows)}</strong> team rows collapsed
            </li>
          ) : null}
          <li>
            <strong>{insights.quality.rejectedRows}</strong> rows rejected
          </li>
          <li>
            <strong>{insights.totals.sports}</strong> disciplines
          </li>
          <li>
            <strong>{data.results.length}</strong> aggregated rows shipped to the client
          </li>
        </ul>
        <p className="fine">
          {real ? (
            <>
              Medal counts use one medal per NOC per event, so every athlete in a squad or crew collapses to a single
              medal — the way published medal tables count team events. Region tags and host nations come from built-in
              reference tables; the Kaggle file itself carries neither. Source:{' '}
              <code>data/raw/athlete_events.csv</code>, rebuilt with <code>npm run data</code>.
            </>
          ) : (
            <>
              Medal counts are modelled at discipline level: one representative event pot per discipline per edition,
              with team medals counted once per NOC. Numbers therefore reproduce the shape of Olympic results —
              dominant programmes, host surges, rising nations — not official medal-table totals. Drop Kaggle's{' '}
              <code>athlete_events.csv</code> into <code>data/raw/</code> and run <code>npm run data</code> to switch
              this dashboard to real results.
            </>
          )}
        </p>
      </footer>
    </div>
  )
}

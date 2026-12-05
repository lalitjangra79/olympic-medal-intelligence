import dataset from '../data/olympic.json'
import insightData from '../data/insights.json'

/* ------------------------------------------------------------------ */
/* Types                                                               */
/* ------------------------------------------------------------------ */

export interface Country {
  noc: string
  name: string
  region: string
  firstYear: number
}

export interface Game {
  year: number
  season: number
  city: string
  hostNoc: string
  sports: number
  golds: number
  nations: number
}

export interface OlympicData {
  generatedAt: string
  source?: 'real' | 'modelled'
  seasons: string[]
  regions: string[]
  sports: string[]
  countries: Country[]
  games: Game[]
  /** [year, seasonIndex, sportIndex, nocIndex, gold, silver, bronze] */
  results: number[][]
}

export interface InsightHost {
  noc: string
  name: string
  year: number
  season: number
  city: string
  golds: number
  baseline: number
  lift: number
}

export interface InsightSport {
  sport: string
  noc: string
  name: string
  share: number
  golds: number
}

export interface Insights {
  totals: {
    editions: number
    nations: number
    sports: number
    golds: number
    medals: number
  }
  hostLift: InsightHost[]
  avgHostLift: number
  concentration: { year: number; season: number; top5Share: number; hhi: number }[]
  movers: { noc: string; name: string; prior: number; recent: number; multiple: number }[]
  sportDominance: InsightSport[]
  allTimeTop: { noc: string; name: string; gold: number }[]
  quality: {
    source?: 'real' | 'modelled'
    rawRows: number
    keptRows: number
    rejectedRows: number
    dedupedRows?: number
    athleteRows?: number
    issues: Record<string, number>
  }
}

export const data = dataset as unknown as OlympicData
export const insights = insightData as unknown as Insights

/* ------------------------------------------------------------------ */
/* Indexes                                                             */
/* ------------------------------------------------------------------ */

export const SEASON_INDEX: Record<string, number> = { Summer: 0, Winter: 1 }

const SPORT_INDEX = new Map(data.sports.map((s, i) => [s, i]))

const REGION_SET = new Map<string, Set<number>>()
for (const [i, c] of data.countries.entries()) {
  let set = REGION_SET.get(c.region)
  if (!set) REGION_SET.set(c.region, (set = new Set()))
  set.add(i)
}

// A handful of disciplines (figure skating, ice hockey) appear in both the
// Summer and Winter programme historically, so track season membership as a set.
const SPORTS_BY_SEASON: Set<number>[] = [new Set(), new Set()]
for (const row of data.results) SPORTS_BY_SEASON[row[1]].add(row[2])

export function sportsForSeason(season: SeasonFilter): string[] {
  if (season === 'All') return data.sports
  const idx = SEASON_INDEX[season]
  return data.sports.filter((_, i) => SPORTS_BY_SEASON[idx].has(i))
}

export const ALL_YEARS = [...new Set(data.games.map((g) => g.year))].sort((a, b) => a - b)

/* ------------------------------------------------------------------ */
/* Filtering                                                           */
/* ------------------------------------------------------------------ */

export type SeasonFilter = 'All' | 'Summer' | 'Winter'

export interface Filter {
  season: SeasonFilter
  from: number
  region: string
  sport: string
}

export interface Totals {
  ci: number
  noc: string
  name: string
  region: string
  gold: number
  silver: number
  bronze: number
  total: number
}

export function selectRows(filter: Filter): number[][] {
  const seasonIdx = filter.season === 'All' ? null : SEASON_INDEX[filter.season]
  const sportIdx = filter.sport === 'All' ? null : SPORT_INDEX.get(filter.sport) ?? null
  const region = filter.region === 'All' ? null : REGION_SET.get(filter.region) ?? new Set<number>()

  return data.results.filter(
    (row) =>
      row[0] >= filter.from &&
      (seasonIdx === null || row[1] === seasonIdx) &&
      (sportIdx === null || row[2] === sportIdx) &&
      (region === null || region.has(row[3])),
  )
}

function buildTable(rows: number[][]): Totals[] {
  const map = new Map<number, Totals>()
  for (const row of rows) {
    const ci = row[3]
    let entry = map.get(ci)
    if (!entry) {
      const country = data.countries[ci]
      entry = {
        ci,
        noc: country.noc,
        name: country.name,
        region: country.region,
        gold: 0,
        silver: 0,
        bronze: 0,
        total: 0,
      }
      map.set(ci, entry)
    }
    entry.gold += row[4]
    entry.silver += row[5]
    entry.bronze += row[6]
    entry.total += row[4] + row[5] + row[6]
  }
  return [...map.values()].sort(
    (a, b) => b.gold - a.gold || b.silver - a.silver || b.bronze - a.bronze || a.name.localeCompare(b.name),
  )
}

/* ------------------------------------------------------------------ */
/* Derived views                                                       */
/* ------------------------------------------------------------------ */

export interface Kpis {
  golds: number
  medals: number
  nations: number
  editions: number
  leader: Totals | null
}

export interface Series {
  ci: number
  noc: string
  name: string
  color: string
  points: { year: number; season: number; value: number }[]
}

export interface Heat {
  decades: number[]
  rows: { noc: string; name: string; cells: number[] }[]
  max: number
}

export interface Dashboard {
  rows: number[][]
  table: Totals[]
  kpis: Kpis
  /** One entry per Games edition in the current filter, in chronological order. */
  editions: { year: number; season: number }[]
  series: Series[]
  heat: Heat
}

const COLORS = ['#e5b54a', '#39d3c0', '#7aa2f7', '#f2708a', '#a78bfa', '#8fd45a', '#f6a35c']

export function buildDashboard(filter: Filter, selected: number | null): Dashboard {
  const rows = selectRows(filter)
  const table = buildTable(rows)

  const editions = data.games
    .filter((g) => g.year >= filter.from && (filter.season === 'All' || g.season === SEASON_INDEX[filter.season]))
    .sort((a, b) => a.year - b.year || a.season - b.season)
    .map((g) => ({ year: g.year, season: g.season }))

  const golds = rows.reduce((sum, r) => sum + r[4], 0)
  const medals = rows.reduce((sum, r) => sum + r[4] + r[5] + r[6], 0)

  const kpis: Kpis = {
    golds,
    medals,
    nations: table.length,
    editions: editions.length,
    leader: table[0] ?? null,
  }

  const picks = table.slice(0, 6).map((t) => t.ci)
  if (selected !== null && !picks.includes(selected) && table.some((t) => t.ci === selected)) {
    picks.push(selected)
  }

  const goldByKey = new Map<string, number>()
  for (const r of rows) {
    const key = `${r[3]}|${r[0]}|${r[1]}`
    goldByKey.set(key, (goldByKey.get(key) ?? 0) + r[4])
  }
  const series: Series[] = picks.map((ci, i) => {
    const country = data.countries[ci]
    return {
      ci,
      noc: country.noc,
      name: country.name,
      color: COLORS[i % COLORS.length],
      points: editions.map((e) => ({
        year: e.year,
        season: e.season,
        value: goldByKey.get(`${ci}|${e.year}|${e.season}`) ?? 0,
      })),
    }
  })

  const lastYear = data.games.reduce((max, g) => Math.max(max, g.year), 1896)
  const decades: number[] = []
  for (let d = 1890; d <= Math.floor(lastYear / 10) * 10; d += 10) decades.push(d)
  const heatRows = table.slice(0, 10).map((t) => ({
    noc: t.noc,
    name: t.name,
    cells: decades.map(() => 0),
  }))
  const heatIndex = new Map(heatRows.map((r, i) => [r.noc, i]))
  let max = 0
  for (const r of rows) {
    const rowIdx = heatIndex.get(data.countries[r[3]].noc)
    if (rowIdx === undefined) continue
    const colIdx = Math.min(decades.length - 1, Math.max(0, Math.floor(r[0] / 10) - 189))
    heatRows[rowIdx].cells[colIdx] += r[4] + r[5] + r[6]
    max = Math.max(max, heatRows[rowIdx].cells[colIdx])
  }

  return {
    rows,
    table,
    kpis,
    editions,
    series,
    heat: { decades, rows: heatRows, max },
  }
}

export function sportsFor(rows: number[][], ci: number, limit = 7) {
  const map = new Map<number, { gold: number; total: number }>()
  for (const r of rows) {
    if (r[3] !== ci) continue
    const entry = map.get(r[2]) ?? { gold: 0, total: 0 }
    entry.gold += r[4]
    entry.total += r[4] + r[5] + r[6]
    map.set(r[2], entry)
  }
  return [...map.entries()]
    .map(([si, v]) => ({ sport: data.sports[si], gold: v.gold, total: v.total }))
    .sort((a, b) => b.gold - a.gold || b.total - a.total)
    .slice(0, limit)
}

export function editionsFor(rows: number[][], ci: number): number {
  const seen = new Set<string>()
  for (const r of rows) if (r[3] === ci) seen.add(`${r[0]}-${r[1]}`)
  return seen.size
}

export function rankOf(table: Totals[], ci: number): number {
  return table.findIndex((t) => t.ci === ci) + 1
}

export const numberFormat = new Intl.NumberFormat('en-US')

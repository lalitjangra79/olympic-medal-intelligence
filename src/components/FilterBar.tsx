import type { Filter, SeasonFilter } from '../lib/analytics'

interface Props {
  filter: Filter
  years: number[]
  sports: string[]
  regions: string[]
  onChange: (next: Partial<Filter>) => void
  onReset: () => void
}

const SEASONS: { id: SeasonFilter; label: string }[] = [
  { id: 'All', label: 'All Games' },
  { id: 'Summer', label: 'Summer' },
  { id: 'Winter', label: 'Winter' },
]

export function FilterBar({ filter, years, sports, regions, onChange, onReset }: Props) {
  return (
    <div className="filterbar">
      <div className="seg" role="group" aria-label="Season">
        {SEASONS.map((s) => (
          <button
            key={s.id}
            type="button"
            className={filter.season === s.id ? 'seg-btn is-active' : 'seg-btn'}
            onClick={() => onChange({ season: s.id, sport: 'All' })}
            aria-pressed={filter.season === s.id}
          >
            {s.label}
          </button>
        ))}
      </div>

      <label className="field">
        <span>From</span>
        <select value={filter.from} onChange={(e) => onChange({ from: Number(e.target.value) })}>
          {years.map((year) => (
            <option key={year} value={year}>
              {year}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Region</span>
        <select value={filter.region} onChange={(e) => onChange({ region: e.target.value })}>
          <option value="All">All regions</option>
          {regions.map((region) => (
            <option key={region} value={region}>
              {region}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span>Discipline</span>
        <select value={filter.sport} onChange={(e) => onChange({ sport: e.target.value })}>
          <option value="All">All disciplines</option>
          {sports.map((sport) => (
            <option key={sport} value={sport}>
              {sport}
            </option>
          ))}
        </select>
      </label>

      <button type="button" className="ghost-btn" onClick={onReset}>
        Reset
      </button>
    </div>
  )
}

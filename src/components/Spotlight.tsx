import { numberFormat, type Totals } from '../lib/analytics'

interface Props {
  country: Totals | null
  sports: { sport: string; gold: number; total: number }[]
  editions: number
  rank: number
  mode: 'leader' | 'selected'
}

export function Spotlight({ country, sports, editions, rank, mode }: Props) {
  if (!country) {
    return (
      <div className="panel span-4">
        <div className="panel-head">
          <div>
            <h2>Nation spotlight</h2>
            <p className="hint">Select a nation from the table</p>
          </div>
        </div>
        <p className="empty">No nation in this slice.</p>
      </div>
    )
  }

  const perEdition = editions ? (country.total / editions).toFixed(1) : '0'
  const best = sports[0]

  return (
    <div className="panel span-4">
      <div className="panel-head">
        <div>
          <h2>Nation spotlight</h2>
          <p className="hint">{mode === 'leader' ? 'Current leader' : 'Selected nation'}</p>
        </div>
        <span className="chip">Rank #{rank}</span>
      </div>

      <div className="spot-head">
        <span className="spot-noc">{country.noc}</span>
        <div>
          <p className="spot-name">{country.name}</p>
          <p className="spot-region">{country.region}</p>
        </div>
      </div>

      <div className="spot-stats">
        <div>
          <p className="stat-label">Gold</p>
          <p className="stat-value gold">{numberFormat.format(country.gold)}</p>
        </div>
        <div>
          <p className="stat-label">Silver</p>
          <p className="stat-value">{numberFormat.format(country.silver)}</p>
        </div>
        <div>
          <p className="stat-label">Bronze</p>
          <p className="stat-value">{numberFormat.format(country.bronze)}</p>
        </div>
        <div>
          <p className="stat-label">Per edition</p>
          <p className="stat-value">{perEdition}</p>
        </div>
      </div>

      <p className="subhead">Strongest disciplines</p>
      <ul className="sportlist">
        {sports.map((s) => (
          <li key={s.sport}>
            <div className="sportrow-head">
              <span>{s.sport}</span>
              <span className="mono">
                {s.gold}G · {s.total}
              </span>
            </div>
            <div className="bar">
              <i style={{ width: `${best && best.gold ? (s.gold / best.gold) * 100 : 0}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

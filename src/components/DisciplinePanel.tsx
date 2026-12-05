import type { InsightSport } from '../lib/analytics'

export function DisciplinePanel({ items }: { items: InsightSport[] }) {
  return (
    <div className="panel span-4">
      <div className="panel-head">
        <div>
          <h2>Discipline strongholds</h2>
          <p className="hint">Largest gold share since Athens 2004</p>
        </div>
      </div>

      <ul className="disc">
        {items.slice(0, 8).map((s) => (
          <li key={s.sport}>
            <div className="disc-top">
              <span className="disc-sport">{s.sport}</span>
              <span className="disc-share">{Math.round(s.share * 100)}%</span>
            </div>
            <div className="disc-bottom">
              <span className="disc-nation">{s.noc}</span>
              <span className="mono">{s.golds} golds</span>
            </div>
            <div className="bar thin">
              <i style={{ width: `${Math.min(100, s.share * 220)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

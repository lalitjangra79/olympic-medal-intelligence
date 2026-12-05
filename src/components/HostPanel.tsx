import type { InsightHost } from '../lib/analytics'

export function HostPanel({ items, average }: { items: InsightHost[]; average: number }) {
  return (
    <div className="panel span-4">
      <div className="panel-head">
        <div>
          <h2>Host advantage</h2>
          <p className="hint">Golds won at home vs. that nation's average</p>
        </div>
      </div>

      <div className="host-hero">
        <p className="host-mult">{average.toFixed(2)}×</p>
        <p className="host-caption">
          Average host lift across {items.length} home Games — the single clearest bias in the dataset.
        </p>
      </div>

      <ul className="host">
        {items.slice(0, 6).map((h) => (
          <li key={`${h.noc}-${h.year}`}>
            <div className="host-row">
              <span className="host-noc">{h.noc}</span>
              <span className="host-city">
                {h.city} {h.year}
              </span>
              <span className="host-lift">{h.lift.toFixed(1)}×</span>
            </div>
            <div className="bar thin">
              <i style={{ width: `${Math.min(100, (h.lift / 4) * 100)}%` }} />
            </div>
            <p className="host-detail">
              {h.golds} golds at home · {h.baseline.toFixed(1)} per edition otherwise
            </p>
          </li>
        ))}
      </ul>
    </div>
  )
}

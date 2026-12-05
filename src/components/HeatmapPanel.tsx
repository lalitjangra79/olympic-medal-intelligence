import type { Heat } from '../lib/analytics'

export function HeatmapPanel({ heat }: { heat: Heat }) {
  if (heat.rows.length === 0) {
    return (
      <div className="panel span-8">
        <div className="panel-head">
          <div>
            <h2>Medals by decade</h2>
            <p className="hint">Volume over time</p>
          </div>
        </div>
        <p className="empty">No medals in this slice.</p>
      </div>
    )
  }

  return (
    <div className="panel span-8">
      <div className="panel-head">
        <div>
          <h2>Medals by decade</h2>
          <p className="hint">
            Top 10 nations in view · all medals · {heat.decades[0]}s → {heat.decades[heat.decades.length - 1]}s
          </p>
        </div>
        <div className="heat-key">
          <span>fewer</span>
          <i style={{ background: 'rgba(229,181,74,0.12)' }} />
          <i style={{ background: 'rgba(229,181,74,0.42)' }} />
          <i style={{ background: 'rgba(229,181,74,0.75)' }} />
          <i style={{ background: 'rgba(229,181,74,1)' }} />
          <span>more</span>
        </div>
      </div>

      <div className="heat">
        <div className="heat-grid heat-head">
          <span />
          {heat.decades.map((d) => (
            <span key={d} className="heat-col">
              {`'${String(d).slice(2)}`}
            </span>
          ))}
        </div>

        {heat.rows.map((row) => (
          <div className="heat-grid" key={row.noc}>
            <span className="heat-label" title={row.name}>
              {row.noc}
            </span>
            {row.cells.map((v, i) => {
              const ratio = heat.max ? v / heat.max : 0
              const content = v > 0 ? v : ''
              return (
                <span
                  key={`${row.noc}-${heat.decades[i]}`}
                  className={ratio > 0.55 ? 'heat-cell is-strong' : 'heat-cell'}
                  style={{ background: v > 0 ? `rgba(229,181,74,${0.1 + ratio * 0.85})` : 'rgba(255,255,255,0.025)' }}
                  title={`${row.name} · ${heat.decades[i]}s: ${v} medals`}
                >
                  {content}
                </span>
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}

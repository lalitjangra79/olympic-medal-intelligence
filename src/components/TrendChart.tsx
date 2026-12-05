import type { Series } from '../lib/analytics'

interface Props {
  editions: { year: number; season: number }[]
  series: Series[]
  scope: string
}

export function TrendChart({ editions, series, scope }: Props) {
  const W = 880
  const H = 340
  const pad = { l: 46, r: 68, t: 18, b: 32 }
  const innerW = W - pad.l - pad.r
  const innerH = H - pad.t - pad.b

  if (editions.length < 2 || series.length === 0) {
    return (
      <div className="panel span-8">
        <div className="panel-head">
          <div>
            <h2>Gold trend</h2>
            <p className="hint">Widen the date range to plot a trend</p>
          </div>
        </div>
        <p className="empty">Not enough editions in this slice.</p>
      </div>
    )
  }

  const rawMax = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.value)))
  const step = rawMax <= 8 ? 2 : rawMax <= 20 ? 5 : rawMax <= 50 ? 10 : rawMax <= 120 ? 20 : 40
  const top = Math.max(step, Math.ceil(rawMax / step) * step)

  const x = (i: number) => pad.l + (i / (editions.length - 1)) * innerW
  const y = (v: number) => pad.t + innerH - (v / top) * innerH

  const yTicks: number[] = []
  for (let v = 0; v <= top; v += step) yTicks.push(v)

  const labelEvery = Math.max(1, Math.round(editions.length / 8))
  const xTicks = editions
    .map((edition, i) => ({ edition, i }))
    .filter(({ i }) => i % labelEvery === 0 || i === editions.length - 1)

  return (
    <div className="panel span-8">
      <div className="panel-head">
        <div>
          <h2>Gold trend</h2>
          <p className="hint">One point per Games edition · {scope}</p>
        </div>
      </div>

      <svg
        className="chart-svg"
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={`Gold medals per Games edition, ${scope}`}
      >
        {yTicks.map((v) => (
          <g key={v}>
            <line className="grid-line" x1={pad.l} x2={pad.l + innerW} y1={y(v)} y2={y(v)} />
            <text className="axis-label" x={pad.l - 10} y={y(v) + 4} textAnchor="end">
              {v}
            </text>
          </g>
        ))}

        {xTicks.map(({ edition, i }) => (
          <text
            key={`${edition.year}-${edition.season}`}
            className="axis-label"
            x={x(i)}
            y={H - 8}
            textAnchor="middle"
          >
            {edition.year}
          </text>
        ))}

        {series.map((s) => {
          const d = s.points
            .map((p, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`)
            .join(' ')
          const last = s.points[s.points.length - 1]
          return (
            <g key={s.ci}>
              <path d={d} fill="none" stroke={s.color} strokeWidth={2.1} strokeLinecap="round" strokeLinejoin="round" />
              {s.points.map((p, i) =>
                p.value > 0 ? (
                  <circle key={`${p.year}-${p.season}`} cx={x(i)} cy={y(p.value)} r={2.4} fill={s.color} opacity={0.9}>
                    <title>{`${s.noc} · ${p.year} ${p.season === 0 ? 'Summer' : 'Winter'}: ${p.value} gold${
                      p.value === 1 ? '' : 's'
                    }`}</title>
                  </circle>
                ) : null,
              )}
              <text className="series-label" x={pad.l + innerW + 8} y={y(last.value) + 3.5} fill={s.color}>
                {s.noc}
              </text>
            </g>
          )
        })}
      </svg>

      <ul className="legend">
        {series.map((s) => (
          <li key={s.ci}>
            <span className="dot" style={{ background: s.color }} />
            <span className="legend-noc">{s.noc}</span>
            <span className="legend-name">{s.name}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

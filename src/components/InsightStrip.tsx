import type { Insights } from '../lib/analytics'

export function InsightStrip({ insights }: { insights: Insights }) {
  const byYear = [...insights.concentration].sort((a, b) => a.year - b.year)
  const latest = byYear[byYear.length - 1]
  const baseline = insights.concentration.find((c) => c.year === 1988) ?? byYear[0]
  const mover = insights.movers[0]
  const dominance = [...insights.sportDominance].sort((a, b) => b.share - a.share)[0]
  const host = insights.hostLift[0]

  return (
    <section className="insights" aria-label="Headline findings">
      <article className="insight">
        <p className="insight-value">{insights.avgHostLift.toFixed(2)}×</p>
        <p className="insight-label">Medals multiply for the host nation</p>
        <p className="insight-note">
          Average gold lift at home across {insights.hostLift.length} Games
          {host ? ` · biggest: ${host.noc} ${host.year} at ${host.lift.toFixed(1)}×` : ''}.
        </p>
      </article>

      <article className="insight">
        <p className="insight-value">{latest ? Math.round(latest.top5Share * 100) : 0}%</p>
        <p className="insight-label">of golds go to five nations</p>
        <p className="insight-note">
          {latest ? `${latest.year} ${latest.season === 0 ? 'Summer' : 'Winter'} Games` : ''}
          {baseline ? ` · ${Math.round(baseline.top5Share * 100)}% back in ${baseline.year}` : ''}. Concentration is
          the story of the modern Games.
        </p>
      </article>

      <article className="insight">
        <p className="insight-value">{mover ? `+${Math.round((mover.multiple - 1) * 100)}%` : '—'}</p>
        <p className="insight-label">{mover ? `${mover.name} is the fastest riser` : 'No clear riser'}</p>
        <p className="insight-note">
          {mover
            ? `${mover.recent.toFixed(1)} golds per edition since 2008 vs ${mover.prior.toFixed(1)} in 1992–2007.`
            : 'Not enough data in the window.'}
        </p>
      </article>

      <article className="insight">
        <p className="insight-value">{dominance ? `${Math.round(dominance.share * 100)}%` : '—'}</p>
        <p className="insight-label">{dominance ? `${dominance.noc} in ${dominance.sport}` : 'No dominant programme'}</p>
        <p className="insight-note">
          {dominance
            ? `Share of all ${dominance.sport.toLowerCase()} golds since Athens 2004 — ${dominance.golds} of them.`
            : 'Not enough data in the window.'}
        </p>
      </article>
    </section>
  )
}

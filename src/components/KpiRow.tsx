import { numberFormat, type Kpis } from '../lib/analytics'

export function KpiRow({ kpis }: { kpis: Kpis }) {
  const perEdition = kpis.editions ? Math.round(kpis.medals / kpis.editions) : 0
  const share = kpis.leader && kpis.golds ? Math.round((kpis.leader.gold / kpis.golds) * 100) : 0

  return (
    <div className="kpis">
      <article className="kpi">
        <p className="kpi-label">Gold medals in view</p>
        <p className="kpi-value gold">{numberFormat.format(kpis.golds)}</p>
        <p className="kpi-note">
          {kpis.nations} nations · {kpis.editions} editions
        </p>
      </article>

      <article className="kpi">
        <p className="kpi-label">Total medals</p>
        <p className="kpi-value">{numberFormat.format(kpis.medals)}</p>
        <p className="kpi-note">{perEdition} medals per edition</p>
      </article>

      <article className="kpi">
        <p className="kpi-label">Leading nation</p>
        <p className="kpi-value tight">
          {kpis.leader ? kpis.leader.noc : '—'}
          <span className="kpi-sub">{share}% of golds</span>
        </p>
        <p className="kpi-note">{kpis.leader ? kpis.leader.name : 'No medals in this slice'}</p>
      </article>

      <article className="kpi">
        <p className="kpi-label">Nations on the table</p>
        <p className="kpi-value tight">
          {kpis.nations}
          <span className="kpi-sub">{kpis.editions} editions</span>
        </p>
        <p className="kpi-note">Countries with at least one medal</p>
      </article>
    </div>
  )
}

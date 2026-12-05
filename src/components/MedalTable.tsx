import { useMemo, useState } from 'react'
import { numberFormat, type Totals } from '../lib/analytics'

type SortKey = 'gold' | 'silver' | 'bronze' | 'total'

const COLUMNS: { key: SortKey; label: string; title: string }[] = [
  { key: 'gold', label: 'G', title: 'Sort by gold' },
  { key: 'silver', label: 'S', title: 'Sort by silver' },
  { key: 'bronze', label: 'B', title: 'Sort by bronze' },
  { key: 'total', label: 'Total', title: 'Sort by total medals' },
]

interface Props {
  table: Totals[]
  selected: number | null
  onSelect: (ci: number) => void
}

export function MedalTable({ table, selected, onSelect }: Props) {
  const [sort, setSort] = useState<SortKey>('gold')
  const [query, setQuery] = useState('')
  const [expanded, setExpanded] = useState(false)

  const rows = useMemo(() => {
    const rank = new Map(table.map((t, i) => [t.ci, i + 1]))
    return [...table]
      .sort((a, b) => b[sort] - a[sort] || b.gold - a.gold || a.name.localeCompare(b.name))
      .map((t) => ({ ...t, rank: rank.get(t.ci) ?? 0 }))
  }, [table, sort])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return rows
    return rows.filter((r) => `${r.noc} ${r.name}`.toLowerCase().includes(q))
  }, [rows, query])

  const visible = expanded ? filtered : filtered.slice(0, 12)
  const maxTotal = table[0]?.total ?? 1

  return (
    <div className="panel span-8">
      <div className="panel-head">
        <div>
          <h2>Medal table</h2>
          <p className="hint">Ranked by gold, silver, then bronze · select a nation to inspect</p>
        </div>
        <input
          className="search"
          type="search"
          placeholder="Search nation"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label="Search nation"
        />
      </div>

      <div className="mt">
        <div className="mt-head">
          <span>#</span>
          <span>NOC</span>
          <span>Nation</span>
          {COLUMNS.map((c) => (
            <button
              key={c.key}
              type="button"
              className={sort === c.key ? 'mt-sort is-active' : 'mt-sort'}
              onClick={() => setSort(c.key)}
              title={c.title}
            >
              {c.label}
            </button>
          ))}
          <span className="mt-barcol">Distribution</span>
        </div>

        {visible.length === 0 && <p className="empty">No nation matches this filter.</p>}

        {visible.map((row) => {
          const width = Math.max(4, Math.round((row.total / maxTotal) * 100))
          return (
            <button
              key={row.ci}
              type="button"
              className={selected === row.ci ? 'mt-row is-selected' : 'mt-row'}
              onClick={() => onSelect(row.ci)}
              aria-pressed={selected === row.ci}
            >
              <span className="mt-rank">{row.rank}</span>
              <span className="mt-noc">{row.noc}</span>
              <span className="mt-name">{row.name}</span>
              <span className="mt-num gold">{row.gold}</span>
              <span className="mt-num">{row.silver}</span>
              <span className="mt-num">{row.bronze}</span>
              <span className="mt-total">{numberFormat.format(row.total)}</span>
              <span className="mt-bar" aria-hidden="true">
                <span className="stack" style={{ width: `${width}%` }}>
                  <i className="g" style={{ flexGrow: row.gold }} />
                  <i className="s" style={{ flexGrow: row.silver }} />
                  <i className="b" style={{ flexGrow: row.bronze }} />
                </span>
              </span>
            </button>
          )
        })}
      </div>

      {filtered.length > 12 && (
        <button type="button" className="link-btn" onClick={() => setExpanded((v) => !v)}>
          {expanded ? 'Show top 12' : `Show all ${filtered.length} nations`}
        </button>
      )}
    </div>
  )
}

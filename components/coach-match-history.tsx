import type { ReactNode } from 'react'

export type HistoryMatch = {
  home: string
  away: string
  homeGoals: number
  awayGoals: number
  date: string
  round: string
  tournament: string
  season: string
}

const months: Record<string, number> = {
  ene: 1, enero: 1, feb: 2, febrero: 2, mar: 3, marzo: 3, abr: 4, abril: 4,
  may: 5, mayo: 5, jun: 6, junio: 6, jul: 7, julio: 7, ago: 8, agosto: 8,
  sep: 9, sept: 9, septiembre: 9, setiembre: 9, oct: 10, octubre: 10,
  nov: 11, noviembre: 11, dic: 12, diciembre: 12,
}

function parseDate(value: string) {
  const text = value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[t\s])/)
  const numeric = text.match(/^(\d{1,2})[/.\-](\d{1,2})(?:[/.\-](\d{4}))?(?:$|[,\s])/)
  const named = text.match(/^(\d{1,2})\s+(?:de\s+)?([a-z]+)\.?\s*(?:de\s+)?(\d{4})?\b/)
  const year = iso ? Number(iso[1]) : Number(numeric?.[3] || named?.[3] || 0)
  const month = iso ? Number(iso[2]) : numeric ? Number(numeric[2]) : months[named?.[2] ?? '']
  const day = Number(iso?.[3] || numeric?.[1] || named?.[1] || 0)
  if (!month || month > 12 || !day || day > 31) return null
  const check = new Date(Date.UTC(year || 2000, month - 1, day))
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null
  return { year, month, day, key: year * 10000 + month * 100 + day }
}

export function CoachMatchHistory({ matches, teamBadge }: { matches: HistoryMatch[]; teamBadge: (name: string) => ReactNode }) {
  const sorted = matches.map((match, index) => ({ ...match, index, parsed: parseDate(match.date) })).sort((a, b) => {
    const category = (match: typeof a) => match.parsed?.year ? 0 : match.parsed ? 1 : 2
    const categoryDiff = category(a) - category(b)
    if (categoryDiff) return categoryDiff
    if (category(a) === 1) {
      const seasonDiff = b.season.localeCompare(a.season, undefined, { numeric: true })
      if (seasonDiff) return seasonDiff
    }
    return (b.parsed?.key ?? 0) - (a.parsed?.key ?? 0) || a.index - b.index
  })
  const groups = [
    { label: 'Con fecha completa', items: sorted.filter((match) => match.parsed?.year) },
    { label: 'Fechas sin año', items: sorted.filter((match) => match.parsed && !match.parsed.year) },
    { label: 'Sin fecha precisa', items: sorted.filter((match) => !match.parsed) },
  ]

  return <section aria-label="Historial de partidos" className="overflow-hidden rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]">
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[color:var(--pt-accent)] px-5 py-4">
      <h2 className="text-xl font-bold">Historial de partidos</h2>
      <p className="text-sm text-emerald-100">{matches.length} {matches.length === 1 ? 'partido jugado' : 'partidos jugados'}</p>
    </div>
    {matches.length === 0 ? <p className="px-5 py-6 text-sm text-emerald-100">Todavía no hay partidos jugados registrados para este DT.</p> : groups.filter((group) => group.items.length > 0).map((group) => <div key={group.label}>
      <h3 className="bg-[color:var(--pt-surface)] px-5 py-3 text-sm font-bold text-emerald-100">{group.label}{group.label === 'Fechas sin año' && <span className="font-normal"> · ordenadas por temporada y día</span>}</h3>
      <ul>{group.items.map((match) => <li key={match.index} className="flex flex-col gap-2 border-t border-[color:var(--pt-accent)]/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-1 text-sm text-emerald-100 sm:min-w-52">
          <span className="font-bold text-white">{match.date || 'Sin fecha'}</span>
          <span>{match.tournament} · {match.season}{match.round ? ` · ${match.round}` : ''}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm font-semibold sm:justify-end">
          <span className="inline-flex items-center gap-2">{teamBadge(match.home)}{match.home}</span>
          <strong className="rounded-md bg-[color:var(--pt-border)] px-3 py-1 text-base text-white" aria-label={`${match.homeGoals} a ${match.awayGoals}`}>{match.homeGoals} - {match.awayGoals}</strong>
          <span className="inline-flex items-center gap-2">{teamBadge(match.away)}{match.away}</span>
        </div>
      </li>)}</ul>
    </div>)}
  </section>
}

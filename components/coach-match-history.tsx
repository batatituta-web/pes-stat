import { useState, type ReactNode } from 'react'

export type HistoryMatch = {
  home: string
  away: string
  homeGoals: number
  awayGoals: number
  coachedHome: boolean
  rivalCoaches: string[]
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

function parseDate(value: string, season: string) {
  const text = value.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^(\d)o(?=\s)/, '$10')
  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[t\s|])/)
  const numeric = text.match(/^(\d{1,2})[/.-](\d{1,2})(?:[/.-](\d{4}))?(?:$|[,\s|])/)
  const named = text.match(/^(\d{1,2})\s+(?:de\s+)?([a-z]+)\.?(?:\s+(?:de\s+)?(\d{4}))?/)
  const explicitYear = Number(iso?.[1] || numeric?.[3] || named?.[3] || 0)
  const seasonStart = season.match(/^(\d{2}|\d{4})\s*\//)?.[1]
  const year = explicitYear || (seasonStart ? Number(seasonStart.length === 2 ? `20${seasonStart}` : seasonStart) : 0)
  const month = iso ? Number(iso[2]) : numeric ? Number(numeric[2]) : months[named?.[2] ?? '']
  const day = Number(iso?.[3] || numeric?.[1] || named?.[1] || 0)
  if (!year || !month || month > 12 || !day || day > 31) return null
  const check = new Date(Date.UTC(year, month - 1, day))
  if (check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null
  return { key: year * 10000 + month * 100 + day, inferred: !explicitYear }
}

export function CoachMatchHistory({ matches, opponents, teamBadge }: { matches: HistoryMatch[]; opponents: string[]; teamBadge: (name: string) => ReactNode }) {
  const [order, setOrder] = useState<'oldest' | 'newest'>('oldest')
  const [opponent, setOpponent] = useState('')
  const filtered = opponent ? matches.filter((match) => match.rivalCoaches.includes(opponent)) : matches
  const results = filtered.reduce((counts, match) => {
    const goalsFor = match.coachedHome ? match.homeGoals : match.awayGoals
    const goalsAgainst = match.coachedHome ? match.awayGoals : match.homeGoals
    if (goalsFor > goalsAgainst) counts.wins++
    else if (goalsFor === goalsAgainst) counts.draws++
    else counts.losses++
    return counts
  }, { wins: 0, draws: 0, losses: 0 })
  const sorted = filtered.map((match, index) => ({ ...match, index, parsed: parseDate(match.date, match.season) })).sort((a, b) => {
    if (!a.parsed || !b.parsed) return Number(!a.parsed) - Number(!b.parsed) || a.index - b.index
    return (order === 'oldest' ? a.parsed.key - b.parsed.key : b.parsed.key - a.parsed.key) || a.index - b.index
  })
  const hasInferredDates = sorted.some((match) => match.parsed?.inferred)

  return <section aria-label="Historial de partidos" className="w-full max-w-4xl overflow-hidden rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]">
    <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-[color:var(--pt-accent)] px-5 py-4">
      <div>
        <h2 className="text-xl font-bold">Historial de partidos</h2>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
          <span className="text-emerald-100">{filtered.length} {filtered.length === 1 ? 'partido jugado' : 'partidos jugados'}</span>
          <span className="rounded-md bg-emerald-800 px-2 py-1 font-semibold text-emerald-50" title="Victorias"><span aria-hidden="true">V</span><span className="sr-only">Victorias</span>: {results.wins}</span>
          <span className="rounded-md bg-amber-300 px-2 py-1 font-semibold text-amber-950" title="Empates"><span aria-hidden="true">E</span><span className="sr-only">Empates</span>: {results.draws}</span>
          <span className="rounded-md bg-red-900 px-2 py-1 font-semibold text-red-50" title="Partidos perdidos"><span aria-hidden="true">P</span><span className="sr-only">Partidos perdidos</span>: {results.losses}</span>
          <span className="rounded-md border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-2 py-1 font-semibold text-emerald-100">Winrate: {filtered.length ? `${(results.wins / filtered.length * 100).toFixed(1).replace('.', ',')}%` : '—'}</span>
        </div>
      </div>
      <div role="group" aria-label="Orden de los partidos" className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-emerald-100">Ordenar por:</span>
        <button type="button" aria-pressed={order === 'newest'} onClick={() => setOrder('newest')} className={`rounded-md border border-[color:var(--pt-accent)] px-3 py-1.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 bg-[color:var(--pt-surface)] text-emerald-100 ${order === 'newest' ? 'ring-2 ring-inset ring-emerald-100' : ''}`}>Más reciente</button>
        <button type="button" aria-pressed={order === 'oldest'} onClick={() => setOrder('oldest')} className={`rounded-md border border-[color:var(--pt-accent)] px-3 py-1.5 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 bg-[color:var(--pt-surface)] text-emerald-100 ${order === 'oldest' ? 'ring-2 ring-inset ring-emerald-100' : ''}`}>Más antiguo</button>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2 border-b border-[color:var(--pt-accent)] px-5 py-3">
      <label htmlFor="history-opponent" className="text-sm font-bold text-emerald-100">VS:</label>
      <select id="history-opponent" value={opponent} onChange={(event) => setOpponent(event.target.value)} className="rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-3 py-2 text-sm font-semibold text-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
        <option value="">Todos los DTs</option>
        {opponents.map((name) => <option key={name} value={name}>{name}</option>)}
      </select>
    </div>
    {sorted.length === 0 ? <p className="px-5 py-6 text-sm text-emerald-100">{opponent ? `No hay partidos registrados contra ${opponent}.` : 'Todavía no hay partidos jugados registrados para este DT.'}</p> : <>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[680px] table-fixed border-collapse text-left text-sm">
          <colgroup><col className="w-[32%]" /><col className="w-[26%]" /><col className="w-[16%]" /><col className="w-[26%]" /></colgroup>
          <thead className="bg-[color:var(--pt-head)] text-emerald-100"><tr>
            <th scope="col" className="px-3 py-2 font-semibold">Fecha y competición</th>
            <th scope="col" className="px-3 py-2 font-semibold">Equipo del DT</th>
            <th scope="col" className="px-3 py-2 text-center font-semibold">Resultado</th>
            <th scope="col" className="px-3 py-2 font-semibold">Rival</th>
          </tr></thead>
          <tbody>{sorted.map((match) => {
            const team = match.coachedHome ? match.home : match.away
            const rival = match.coachedHome ? match.away : match.home
            const goalsFor = match.coachedHome ? match.homeGoals : match.awayGoals
            const goalsAgainst = match.coachedHome ? match.awayGoals : match.homeGoals
            const outcome = goalsFor > goalsAgainst ? 'Victoria' : goalsFor < goalsAgainst ? 'Derrota' : 'Empate'
            const resultClass = outcome === 'Victoria' ? 'bg-emerald-800 text-emerald-50' : outcome === 'Derrota' ? 'bg-red-900 text-red-50' : 'bg-amber-300 text-amber-950'
            return <tr key={match.index} className="border-t border-[color:var(--pt-accent)]/40 even:bg-[color:var(--pt-surface)]">
              <td className="px-3 py-2"><span className="block font-semibold">{match.date || 'Sin fecha precisa'}{match.parsed?.inferred && <span className="sr-only"> (año estimado por temporada)</span>}</span><span className="text-emerald-100">{match.tournament} · {match.season}{match.round ? ` · ${match.round}` : ''}</span></td>
              <td className="px-3 py-2"><span className="flex items-center gap-2 font-semibold">{teamBadge(team)}{team}</span><span className="sr-only">{match.coachedHome ? 'Local' : 'Visitante'}</span></td>
              <td className="px-3 py-2 text-center"><span className={`inline-flex min-w-20 items-center justify-center rounded-md px-3 py-1.5 font-bold tabular-nums ${resultClass}`} aria-label={`${outcome}, ${goalsFor} a ${goalsAgainst}`}>{goalsFor} - {goalsAgainst}</span></td>
              <td className="px-3 py-2"><span className="flex items-center gap-2">{teamBadge(rival)}{rival}</span></td>
            </tr>
          })}</tbody>
        </table>
      </div>
      {hasInferredDates && <p className="border-t border-[color:var(--pt-accent)]/40 px-5 py-3 text-sm text-emerald-100">Las fechas sin año se ordenan usando el año inicial de su temporada. Las fechas imprecisas aparecen al final.</p>}
      {!hasInferredDates && sorted.some((match) => !match.parsed) && <p className="border-t border-[color:var(--pt-accent)]/40 px-5 py-3 text-sm text-emerald-100">Las fechas imprecisas aparecen al final.</p>}
    </>}
  </section>
}

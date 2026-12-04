import { Trophy } from 'lucide-react'

export type CoachTrophy = { tournament: string; season: string; team: string }

export function CoachTrophyCabinet({ trophies }: { trophies: CoachTrophy[] }) {
  return (
    <section aria-labelledby="trophy-cabinet-title" className="overflow-hidden rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-deep)] shadow-xl">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] px-5 py-4 sm:px-7">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-emerald-200">Palmarés</p>
          <h2 id="trophy-cabinet-title" className="text-xl font-black text-white sm:text-2xl">Vitrina de trofeos</h2>
        </div>
        <span className="rounded-full border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-3 py-1 text-sm font-bold text-emerald-100">{trophies.length} {trophies.length === 1 ? 'título' : 'títulos'}</span>
      </div>
      <div className="min-h-64 p-5 sm:p-7">
        {trophies.length > 0 ? (
          <ul className="flex flex-wrap items-stretch gap-4">
            {trophies.map((trophy) => (
              <li key={`${trophy.tournament}::${trophy.season}::${trophy.team}`} className="flex min-h-48 w-full flex-col items-center justify-end gap-2 rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-4 py-5 text-center sm:w-48">
                <Trophy aria-hidden="true" className="size-16 text-amber-300" strokeWidth={1.5} />
                <p className="text-sm font-bold text-white">{trophy.tournament}</p>
                <p className="text-sm text-emerald-100">{trophy.team} · {trophy.season}</p>
              </li>
            ))}
          </ul>
        ) : (
          <div className="flex min-h-48 flex-col items-center justify-center gap-3 text-center">
            <Trophy aria-hidden="true" className="size-14 text-emerald-200/60" strokeWidth={1.25} />
            <p className="font-bold text-white">La vitrina todavía está vacía</p>
            <p className="max-w-md text-sm leading-relaxed text-emerald-100">Los títulos aparecerán aquí cuando se registre un campeón para un equipo y temporada de este DT.</p>
          </div>
        )}
      </div>
      <div aria-hidden="true" className="h-3 border-t border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]" />
    </section>
  )
}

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
      <div className="relative aspect-[1376/768] bg-[url('/images/vitrina-trofeos.png')] bg-cover bg-center">
        {trophies.length > 0 && (
          <ul aria-label="Trofeos ganados" className="absolute inset-x-[17%] top-[24%] bottom-[22%] flex items-end gap-2 overflow-x-auto pb-2 sm:gap-4">
            {trophies.map((trophy) => (
              <li key={`${trophy.tournament}::${trophy.season}::${trophy.team}`} className="flex w-28 shrink-0 flex-col items-center gap-1 rounded-lg bg-[color:var(--pt-deep)]/90 p-2 text-center sm:w-36 sm:p-3">
                <Trophy aria-hidden="true" className="size-8 text-amber-300 sm:size-14" strokeWidth={1.5} />
                <p className="text-sm font-bold leading-tight text-white">{trophy.tournament}</p>
                <p className="text-sm leading-tight text-emerald-100">{trophy.team} · {trophy.season}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {trophies.length === 0 && (
        <div className="flex flex-col items-center gap-1 bg-[color:var(--pt-surface-hover)] px-5 py-4 text-center">
          <p className="font-bold text-white">La vitrina todavía está vacía</p>
          <p className="max-w-md text-sm leading-relaxed text-emerald-100">Los títulos aparecerán aquí cuando se registre un campeón para un equipo y temporada de este DT.</p>
        </div>
      )}
    </section>
  )
}

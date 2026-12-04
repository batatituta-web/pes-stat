import { Trophy } from 'lucide-react'

export type CoachTrophy = { tournament: string; season: string; team: string }

export function CoachTrophyCabinet({ trophies }: { trophies: CoachTrophy[] }) {
  return (
    <section aria-label="Vitrina de trofeos">
      <div className="relative aspect-[1376/768]">
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/images/vitrina-trofeos.png')] bg-cover bg-center" style={{ clipPath: 'polygon(8% 6%, 92.5% 6%, 92% 10%, 89.5% 10%, 89.5% 88%, 91% 88%, 91% 100%, 9.5% 100%, 9.5% 88%, 10.5% 88%, 10.5% 10%, 8.5% 10%)' }} />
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
      {trophies.length === 0 && <p className="sr-only">La vitrina todavía está vacía.</p>}
    </section>
  )
}

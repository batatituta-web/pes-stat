import { Trophy } from 'lucide-react'

export type CoachTrophy = { tournament: string; season: string; team: string }

export function CoachTrophyCabinet({ trophies }: { trophies: CoachTrophy[] }) {
  return (
    <section aria-label="Vitrina de trofeos" className="flex justify-center">
      <div className="relative aspect-[479/588] w-full sm:aspect-[3/2] xl:aspect-[2/1]">
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/images/vitrina-metal.png')] bg-no-repeat" style={{ backgroundSize: '287.3% 130.6%', backgroundPosition: 'center 58.3%' }} />
        {trophies.length > 0 && (
          <ul aria-label="Trofeos ganados" tabIndex={0} className="absolute inset-x-[4%] top-[35%] bottom-[34%] flex items-end gap-2 overflow-x-auto pb-1 sm:gap-4">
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

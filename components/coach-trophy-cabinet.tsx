import { Trophy } from 'lucide-react'

export type CoachTrophy = { tournament: string; season: string; team: string }

const trophyImages: Record<string, string> = {
  'Champions League': '/images/trophy-champions.png',
  'UEFA Champions League': '/images/trophy-champions.png',
  'Copa América': '/images/trophy-copa-america.png',
  Mundial: '/images/trophy-mundial.png',
  'Europa League': '/images/trophy-europa-league.png',
  Eurocopa: '/images/trophy-eurocopa.png',
  'UEFA Super Cup': '/images/trophy-uefa-super-cup.png',
  Libertadores: '/images/trophy-libertadores.png',
  Sudamericana: '/images/trophy-sudamericana.png',
  'Recopa Sudamericana': '/images/trophy-recopa.png',
  'Premier League': '/images/trophy-premier-league.png',
  'FA Cup': '/images/trophy-fa-cup.png',
  'Community Shield': '/images/trophy-community-shield.png',
  'La Liga': '/images/trophy-la-liga.png',
  'Copa del Rey': '/images/trophy-copa-del-rey.png',
  'Supercopa de España': '/images/trophy-supercopa-espana.png',
  'Serie A': '/images/trophy-serie-a.png',
  'Coppa Italia': '/images/trophy-coppa-italia.png',
  'Supercoppa Italiana': '/images/trophy-supercoppa-italiana.png',
  Brasileirao: '/images/trophy-brasileirao.png',
  'Copa do Brasil': '/images/trophy-copa-do-brasil.png',
  'Supercopa Rei': '/images/trophy-supercopa-rei.png',
  'Liga Profesional Argentina': '/images/trophy-liga-argentina.png',
  'Copa Argentina': '/images/trophy-copa-argentina.png',
  'Supercopa Argentina': '/images/trophy-supercopa-argentina.png',
}

export function CoachTrophyCabinet({ trophies }: { trophies: CoachTrophy[] }) {
  return (
    <section aria-label="Vitrina de trofeos" className="flex justify-center">
      <div className="relative aspect-[479/588] w-full sm:aspect-[3/2] xl:aspect-[2/1]">
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/images/vitrina-metal.png')] bg-no-repeat" style={{ backgroundSize: '287.3% 130.6%', backgroundPosition: 'center 58.3%' }} />
        {trophies.length > 0 && (
          <ul aria-label="Trofeos ganados" tabIndex={0} className="absolute inset-x-[4%] top-[35%] bottom-[34%] flex items-end gap-2 overflow-x-auto pb-1 sm:gap-4">
            {trophies.map((trophy) => (
              <li key={`${trophy.tournament}::${trophy.season}::${trophy.team}`} className="flex w-20 shrink-0 items-end justify-center sm:w-28">
                {trophyImages[trophy.tournament] ? (
                  <img src={trophyImages[trophy.tournament]} alt="" className="h-14 w-20 object-contain object-bottom sm:h-24 sm:w-28" />
                ) : (
                  <Trophy aria-hidden="true" className="size-8 text-amber-300 sm:size-14" strokeWidth={1.5} />
                )}
                <span className="sr-only">{trophy.tournament}, {trophy.team}, {trophy.season}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {trophies.length === 0 && <p className="sr-only">La vitrina todavía está vacía.</p>}
    </section>
  )
}

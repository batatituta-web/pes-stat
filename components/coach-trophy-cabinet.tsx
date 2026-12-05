import { Trophy } from 'lucide-react'

export type CoachTrophy = { tournament: string; season: string; team: string }

type TrophyImage = {
  file: string
  heightCm: number
  image: [width: number, height: number]
  bounds: [left: number, top: number, width: number, height: number]
}

const champions: TrophyImage = { file: 'champions', heightCm: 73.5, image: [1088, 1445], bounds: [126, 19, 836, 1362] }

const trophyImages: Record<string, TrophyImage> = {
  'Champions League': champions,
  'UEFA Champions League': champions,
  'Copa América': { file: 'copa-america', heightCm: 75, image: [735, 752], bounds: [202, 5, 334, 743] },
  Mundial: { file: 'mundial', heightCm: 36.8, image: [700, 700], bounds: [252, 146, 185, 470] },
  'Europa League': { file: 'europa-league', heightCm: 65, image: [1000, 1000], bounds: [289, 38, 421, 928] },
  Eurocopa: { file: 'eurocopa', heightCm: 60, image: [870, 890], bounds: [269, 21, 323, 841] },
  'UEFA Super Cup': { file: 'uefa-super-cup', heightCm: 58, image: [698, 392], bounds: [288, 45, 166, 347] },
  Libertadores: { file: 'libertadores', heightCm: 98, image: [789, 2048], bounds: [75, 21, 657, 2000] },
  Sudamericana: { file: 'sudamericana', heightCm: 45, image: [736, 1362], bounds: [56, 43, 636, 1291] },
  'Recopa Sudamericana': { file: 'recopa', heightCm: 67, image: [1126, 1747], bounds: [28, 15, 1055, 1720] },
  'Premier League': { file: 'premier-league', heightCm: 104, image: [816, 1295], bounds: [44, 164, 709, 1099] },
  'FA Cup': { file: 'fa-cup', heightCm: 61.5, image: [602, 460], bounds: [181, 2, 239, 450] },
  'Community Shield': { file: 'community-shield', heightCm: 58, image: [736, 736], bounds: [12, 16, 713, 705] },
  'La Liga': { file: 'la-liga', heightCm: 60, image: [1920, 1080], bounds: [528, 55, 867, 1009] },
  'Copa del Rey': { file: 'copa-del-rey', heightCm: 77, image: [300, 300], bounds: [70, 0, 162, 300] },
  'Supercopa de España': { file: 'supercopa-espana', heightCm: 58, image: [1200, 900], bounds: [377, 69, 454, 814] },
  'Serie A': { file: 'serie-a', heightCm: 58, image: [735, 1140], bounds: [20, 38, 682, 1060] },
  'Coppa Italia': { file: 'coppa-italia', heightCm: 60, image: [672, 1536], bounds: [42, 54, 585, 1399] },
  'Supercoppa Italiana': { file: 'supercoppa-italiana', heightCm: 77, image: [800, 800], bounds: [260, 22, 280, 757] },
  Brasileirao: { file: 'brasileirao', heightCm: 60, image: [910, 607], bounds: [261, 14, 393, 583] },
  'Copa do Brasil': { file: 'copa-do-brasil', heightCm: 61, image: [613, 734], bounds: [0, 0, 613, 734] },
  'Supercopa Rei': { file: 'supercopa-rei', heightCm: 65, image: [291, 500], bounds: [13, 23, 265, 454] },
  'Liga Profesional Argentina': { file: 'liga-argentina', heightCm: 60, image: [112, 300], bounds: [0, 0, 112, 300] },
  'Copa Argentina': { file: 'copa-argentina', heightCm: 50, image: [223, 395], bounds: [31, 33, 168, 340] },
  'Supercopa Argentina': { file: 'supercopa-argentina', heightCm: 60, image: [300, 300], bounds: [68, 1, 164, 298] },
}

function TrophyImage({ trophy }: { trophy: TrophyImage }) {
  const [left, top, width, height] = trophy.bounds
  const visibleHeight = `calc(var(--champions-height) * ${trophy.heightCm / 73.5})`

  return (
    <span className="relative block shrink-0 overflow-hidden" style={{ height: visibleHeight, width: `calc(${visibleHeight} * ${width / height})` }}>
      <img
        src={`/images/trophy-${trophy.file}.png`}
        alt=""
        className="absolute max-w-none"
        style={{ height: `${(trophy.image[1] / height) * 100}%`, left: `${-(left / width) * 100}%`, top: `${-(top / height) * 100}%` }}
      />
    </span>
  )
}

export function CoachTrophyCabinet({ trophies }: { trophies: CoachTrophy[] }) {
  return (
    <section aria-label="Vitrina de trofeos" className="flex justify-center">
      <div className="@container relative aspect-[479/588] w-full sm:aspect-[3/2] xl:aspect-[2/1]">
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/images/vitrina-metal.png')] bg-no-repeat" style={{ backgroundSize: '287.3% 130.6%', backgroundPosition: 'center 58.3%' }} />
        {trophies.length > 0 && (
          <ul aria-label="Trofeos ganados" tabIndex={0} className="absolute inset-x-[4%] top-[35%] bottom-[34%] flex items-end gap-2 overflow-x-auto pb-1 [--champions-height:min(3.5rem,calc(25cqw-3px))] sm:gap-4 sm:[--champions-height:min(6.25rem,calc(14cqw-3px))] xl:[--champions-height:min(6.25rem,calc(10cqw-3px))]">
            {trophies.map((trophy) => (
              <li key={`${trophy.tournament}::${trophy.season}::${trophy.team}`} className="flex w-20 shrink-0 items-end justify-center sm:w-28">
                {trophyImages[trophy.tournament] ? (
                  <TrophyImage trophy={trophyImages[trophy.tournament]} />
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

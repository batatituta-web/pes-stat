'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Trophy } from 'lucide-react'

export type CoachTrophy = { tournament: string; season: string; team: string; kind?: 'golden-boot' | 'metavision'; player?: string; goals?: number; assists?: number }

type TrophyImage = {
  file: string
  heightCm: number
  image: [width: number, height: number]
  bounds: [left: number, top: number, width: number, height: number]
}

const champions: TrophyImage = { file: 'champions', heightCm: 73.5, image: [1088, 1445], bounds: [126, 19, 836, 1362] }
const goldenBoot: TrophyImage = { file: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/imagen_2026-12-08_141129946-lTDEi09lKFMwbAkg8odkPTwDlSYQx0.png', heightCm: 30, image: [698, 516], bounds: [10, 15, 675, 490] }
const metavisionTrophy: TrophyImage = { file: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/imagen_2026-12-12_210601237-UKo84KQssuBQQ9CVCijF8w7K6kWugC.png', heightCm: 60, image: [1155, 864], bounds: [170, 55, 825, 775] }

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
        src={trophy.file.startsWith('https://') ? trophy.file : `/images/trophy-${trophy.file}.png`}
        alt=""
        className="absolute max-w-none"
        style={{ height: `${(trophy.image[1] / height) * 100}%`, left: `${-(left / width) * 100}%`, top: `${-(top / height) * 100}%` }}
      />
    </span>
  )
}

function TrophyDetails({ trophy, column, columns, teamBadge, tournamentDisplayName }: { trophy: CoachTrophy; column: number; columns: number; teamBadge: (name: string) => ReactNode; tournamentDisplayName: (tournament: string) => string }) {
  const [touchOpen, setTouchOpen] = useState(false)
  const [hoverOpen, setHoverOpen] = useState(false)
  const pointerType = useRef('')
  const image = trophy.kind === 'metavision' ? metavisionTrophy : trophy.kind === 'golden-boot' ? goldenBoot : trophyImages[trophy.tournament]
  const title = trophy.kind === 'metavision' ? `Metavision (Local) · ${tournamentDisplayName(trophy.tournament)}` : trophy.kind === 'golden-boot' ? `Bota de Oro (Local) · ${tournamentDisplayName(trophy.tournament)}` : tournamentDisplayName(trophy.tournament)
  const tooltipPosition = column === 0 ? 'left-0' : column === columns - 1 ? 'right-0' : 'left-1/2 -translate-x-1/2'

  return (
    <button
      type="button"
      aria-label={`${title}, ${trophy.player ? `${trophy.player}, ${trophy.kind === 'metavision' ? `${trophy.assists} asistencias` : `${trophy.goals} goles`}, ` : ''}${trophy.team}, ${trophy.season}`}
      data-open={touchOpen || hoverOpen}
      onPointerEnter={(event) => {
        if (event.pointerType === 'mouse' || event.pointerType === 'pen') setHoverOpen(true)
      }}
      onPointerLeave={() => setHoverOpen(false)}
      onPointerDown={(event) => { pointerType.current = event.pointerType }}
      onClick={() => {
        if (pointerType.current === 'touch') setTouchOpen((open) => !open)
        pointerType.current = ''
      }}
      onBlur={() => setTouchOpen(false)}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setHoverOpen(false)
          setTouchOpen(false)
          event.currentTarget.blur()
        }
      }}
      className="group relative block cursor-pointer rounded-sm focus-visible:z-10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring data-[open=true]:z-10"
    >
      <span aria-hidden="true" className="pointer-events-none absolute bottom-0 left-1/2 h-[135%] w-28 -translate-x-1/2 bg-[linear-gradient(to_top,rgba(255,255,255,0.55),rgba(255,255,255,0.12)_55%,transparent)] opacity-0 transition-opacity duration-300 [clip-path:polygon(44%_100%,56%_100%,100%_0,0_0)] group-focus-visible:opacity-100 group-data-[open=true]:opacity-100 motion-reduce:transition-none" />
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-2 left-1/2 h-5 w-20 -translate-x-1/2 bg-[radial-gradient(ellipse,rgba(255,255,255,0.8),transparent_70%)] opacity-0 transition-opacity duration-300 group-focus-visible:opacity-100 group-data-[open=true]:opacity-100 motion-reduce:transition-none" />
      <span className="relative block grayscale brightness-50 transition-[filter] duration-300 group-focus-visible:grayscale-0 group-focus-visible:brightness-110 group-data-[open=true]:grayscale-0 group-data-[open=true]:brightness-110 motion-reduce:transition-none">
        {image ? (
          <TrophyImage trophy={image} />
        ) : (
          <Trophy aria-hidden="true" className="text-amber-300" style={{ width: 'calc(var(--champions-height) * 0.56)', height: 'calc(var(--champions-height) * 0.56)' }} strokeWidth={1.5} />
        )}
      </span>
      <span aria-hidden="true" className={`pointer-events-none invisible absolute top-full z-10 mt-2 w-max max-w-48 rounded-md border border-border bg-popover px-3 py-2 text-left text-sm leading-5 text-popover-foreground shadow-lg group-focus-visible:visible group-data-[open=true]:visible ${tooltipPosition}`}>
        <span className="block font-semibold">{title}</span>
        {trophy.player && <span className="block">{trophy.player} · {trophy.kind === 'metavision' ? `${trophy.assists} asistencias` : `${trophy.goals} goles`}</span>}
        <span className="flex items-center gap-2">
          <span className="shrink-0 [&>img]:mr-0">{teamBadge(trophy.team)}</span>
          <span>{trophy.team} · {trophy.season}</span>
        </span>
      </span>
    </button>
  )
}

export function CoachTrophyCabinet({ trophies, teamBadge, tournamentDisplayName }: { trophies: CoachTrophy[]; teamBadge: (name: string) => ReactNode; tournamentDisplayName: (tournament: string) => string }) {
  const cabinetRef = useRef<HTMLDivElement>(null)
  const [cabinetWidth, setCabinetWidth] = useState(1000)

  useEffect(() => {
    const cabinet = cabinetRef.current
    if (!cabinet) return

    const observer = new ResizeObserver(([entry]) => setCabinetWidth(entry.contentRect.width))
    observer.observe(cabinet)
    return () => observer.disconnect()
  }, [])

  const slotWidth = cabinetWidth < 640 ? 88 : 128
  const capacity = Math.max(1, Math.floor(cabinetWidth * 0.92 / slotWidth))
  const shelfCount = Math.min(3, Math.max(1, Math.ceil(trophies.length / capacity)))
  const columns = Math.max(1, Math.ceil(trophies.length / shelfCount))
  const widestTrophy = Math.max(1, ...trophies.map(({ tournament, kind }) => {
    const image = kind === 'metavision' ? metavisionTrophy : kind === 'golden-boot' ? goldenBoot : trophyImages[tournament]
    return image ? (image.heightCm / 73.5) * (image.bounds[2] / image.bounds[3]) : 1
  }))
  const fitWidth = `calc(92cqw / ${columns} * 0.8 / ${widestTrophy})`

  return (
    <section aria-label="Vitrina de trofeos" className="flex justify-center">
      <div ref={cabinetRef} className="@container relative aspect-[479/588] w-full sm:aspect-[3/2] xl:aspect-[2/1]">
        <div aria-hidden="true" className="absolute inset-0 bg-[url('/images/vitrina-metal.png')] bg-no-repeat" style={{ backgroundSize: '287.3% 130.6%', backgroundPosition: 'center 58.3%' }} />
        {trophies.length === 0 && (
          <img src="/images/cabinet-cobweb.png" alt="" aria-hidden="true" className="pointer-events-none absolute left-[5%] top-[5%] w-[28%] mix-blend-screen opacity-70" />
        )}
        {trophies.length > 0 && (
          <ul
            aria-label="Trofeos ganados"
            className="absolute inset-x-[4%] top-[4%] bottom-[3%] grid grid-rows-3 items-end [--champions-height:min(3.5rem,calc(25cqw-3px),var(--fit-width))] sm:[--champions-height:min(6.25rem,calc(14cqw-3px),var(--fit-width))] xl:[--champions-height:min(6.25rem,calc(10cqw-3px),var(--fit-width))]"
            style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 8rem))`, '--fit-width': fitWidth } as React.CSSProperties}
          >
            {trophies.map((trophy, index) => (
              <li
                key={`${trophy.kind ?? 'champion'}::${trophy.tournament}::${trophy.season}::${trophy.team}`}
                className="flex min-w-0 items-end justify-center pb-1"
                style={{ gridRow: shelfCount === 1 ? 2 : Math.floor(index / columns) + 1, gridColumn: index % columns + 1 }}
              >
                <TrophyDetails trophy={trophy} column={index % columns} columns={columns} teamBadge={teamBadge} tournamentDisplayName={tournamentDisplayName} />
              </li>
            ))}
          </ul>
        )}
      </div>
      {trophies.length === 0 && <p className="sr-only">La vitrina todavía está vacía.</p>}
    </section>
  )
}

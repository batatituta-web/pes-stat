import type { CoachTeams } from './dt-profiles'
import { findTeamCoach, getCoachProbability, type buildCoachHistory } from '@/lib/coach-match-probability'

export function MatchProbability({ home, away, season, competition, coachTeams, history }: {
  home?: string
  away?: string
  season: string
  competition: string
  coachTeams: CoachTeams
  history: ReturnType<typeof buildCoachHistory>
}) {
  const homeCoach = home && findTeamCoach(coachTeams, home, season, competition)
  const awayCoach = away && findTeamCoach(coachTeams, away, season, competition)
  const probability = homeCoach && awayCoach ? getCoachProbability(history, homeCoach, awayCoach) : undefined

  if (!home || !away) return <p className="px-3 pb-2 text-center text-xs text-emerald-100">Probabilidad disponible cuando se definan los equipos.</p>
  if (!homeCoach || !awayCoach || homeCoach === awayCoach) return <p className="px-3 pb-2 text-center text-xs text-emerald-100">Probabilidad no disponible: DT sin identificar.</p>
  if (!probability) return <p className="px-3 pb-2 text-center text-xs text-emerald-100">Sin enfrentamientos registrados entre {homeCoach} y {awayCoach}.</p>

  return <div role="group" className="flex flex-col gap-1 px-3 pb-2 text-xs text-emerald-100" aria-label={`Frecuencia histórica según ${probability.total} enfrentamientos entre ${homeCoach} y ${awayCoach}: ${home} ${probability.home}%, empate ${probability.draw}%, ${away} ${probability.away}%`}>
    <div className="flex items-center justify-between gap-2 font-semibold" aria-hidden="true"><span>Local {probability.home}%</span><span>Empate {probability.draw}%</span><span>Visitante {probability.away}%</span></div>
    <div className="flex h-1.5 overflow-hidden rounded-full bg-[color:var(--pt-accent)]" aria-hidden="true"><span className="bg-amber-300" style={{ width: `${probability.home}%` }} /><span className="bg-emerald-100" style={{ width: `${probability.draw}%` }} /><span className="bg-emerald-500" style={{ width: `${probability.away}%` }} /></div>
    <p className="text-center">Historial entre DTs · {probability.total} {probability.total === 1 ? 'partido' : 'partidos'}</p>
  </div>
}

import type { CoachTeams } from '@/components/dt-profiles'

type BracketMatch = { home: string; away: string; homeGoals: string; awayGoals: string; secondLegHomeGoals?: string; secondLegAwayGoals?: string }
type TournamentSnapshot = {
  players?: { id: string; name: string }[]
  matches?: { home: string; away: string; homeGoals: number; awayGoals: number; status?: 'played' | 'upcoming' }[]
  copaVisualBracket?: { round16: BracketMatch[]; quarterfinals: BracketMatch[]; semifinals: BracketMatch[]; final: BracketMatch }
}
type CoachRecord = { first: string; firstWins: number; draws: number; secondWins: number }

export function normalizeTeamName(name: string) {
  return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

export function shortSeasonValue(season: string) {
  const parts = season.split('/')
  return parts.length === 2 ? parts.map((part) => part.trim().slice(-2)).join('/') : ''
}

export function isTournamentAssignedToCoach(coach: string, teamName: string, season: string, tournament: string) {
  const team = normalizeTeamName(teamName)
  if (shortSeasonValue(season) !== '24/25' || !['platense', 'flamengo'].includes(team)) return true
  if (coach === 'Bot (NORMAL)') return tournament === 'Libertadores'
  if (coach === 'Gaby_Gy') return team === 'platense'
    ? ['Liga Profesional Argentina', 'Copa Argentina'].includes(tournament)
    : ['Brasileirao', 'Copa do Brasil'].includes(tournament)
  return true
}

export function findTeamCoach(coachTeams: CoachTeams, teamName: string, season: string, tournament: string) {
  const normalizedName = normalizeTeamName(teamName)
  const normalizedSeason = shortSeasonValue(season)
  if (!normalizedName || !normalizedSeason) return undefined
  const coaches = Object.entries(coachTeams).filter(([coach, teams]) => teams.some((team) =>
    normalizeTeamName(team.name) === normalizedName && shortSeasonValue(team.season) === normalizedSeason && isTournamentAssignedToCoach(coach, team.name, team.season, tournament),
  ))
  return coaches.length === 1 ? coaches[0][0] : undefined
}

function pairKey(first: string, second: string) {
  return JSON.stringify([first, second].sort())
}

function validScore(value: number | string | undefined) {
  return value !== '' && value != null && Number.isInteger(Number(value)) && Number(value) >= 0
}

export function buildCoachHistory(coachTeams: CoachTeams, states: Record<string, TournamentSnapshot>) {
  const records = new Map<string, CoachRecord>()
  for (const [key, state] of Object.entries(states)) {
    const [tournament, season] = key.split('::')
    if (!season) continue
    const coaches = new Map((state.players ?? []).map((player) => [player.id, findTeamCoach(coachTeams, player.name, season, tournament)]))
    const record = (home: string, away: string, homeGoals: number | string | undefined, awayGoals: number | string | undefined) => {
      const homeCoach = coaches.get(home)
      const awayCoach = coaches.get(away)
      if (!home || !away || home === away || !homeCoach || !awayCoach || homeCoach === awayCoach || !validScore(homeGoals) || !validScore(awayGoals)) return
      const key = pairKey(homeCoach, awayCoach)
      const first = [homeCoach, awayCoach].sort()[0]
      const entry = records.get(key) ?? { first, firstWins: 0, draws: 0, secondWins: 0 }
      if (Number(homeGoals) === Number(awayGoals)) entry.draws++
      else if ((Number(homeGoals) > Number(awayGoals) ? homeCoach : awayCoach) === first) entry.firstWins++
      else entry.secondWins++
      records.set(key, entry)
    }
    for (const match of state.matches ?? []) {
      if (match.status !== 'upcoming') record(match.home, match.away, match.homeGoals, match.awayGoals)
    }
    const bracket = state.copaVisualBracket
    if (!bracket) continue
    for (const round of ['round16', 'quarterfinals', 'semifinals', 'final'] as const) {
      const roundMatches = bracket[round]
      for (const match of Array.isArray(roundMatches) ? roundMatches : [roundMatches]) {
        if (!match) continue
        record(match.home, match.away, match.homeGoals, match.awayGoals)
        if (round !== 'final' && ['Champions League', 'Europa League', 'UEFA Champions League', 'Libertadores', 'Sudamericana'].includes(tournament)) {
          record(match.away, match.home, match.secondLegHomeGoals, match.secondLegAwayGoals)
        }
      }
    }
  }
  return records
}

export function getCoachProbability(records: Map<string, CoachRecord>, homeCoach: string, awayCoach: string) {
  if (homeCoach === awayCoach) return undefined
  const record = records.get(pairKey(homeCoach, awayCoach))
  if (!record) return undefined
  const homeWins = record.first === homeCoach ? record.firstWins : record.secondWins
  const awayWins = record.first === awayCoach ? record.firstWins : record.secondWins
  const total = homeWins + record.draws + awayWins
  const exact = [homeWins, record.draws, awayWins].map((count) => count * 100 / total)
  const percentages = exact.map(Math.floor)
  const order = exact.map((value, index) => ({ index, remainder: value - percentages[index] })).sort((a, b) => b.remainder - a.remainder)
  const remaining = 100 - percentages.reduce((sum, value) => sum + value, 0)
  for (let i = 0; i < remaining; i++) percentages[order[i].index]++
  return { home: percentages[0], draw: percentages[1], away: percentages[2], total }
}

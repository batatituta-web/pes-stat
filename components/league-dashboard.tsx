'use client'

import useSWR from 'swr'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ChevronDown, ChevronLeft, ChevronRight, Circle, CirclePlus, Globe2, LayoutDashboard, ListOrdered, MoreHorizontal, Play, Square, Trash2, Settings2, Shield, Trophy, Users } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { stableStringify } from '@/lib/sync-utils'
import { authClient } from '@/lib/auth-client'
import { AuthControls } from '@/components/auth-controls'
import { DtProfiles, type CoachTeams } from '@/components/dt-profiles'
import { calculateTable, getLaLigaQualificationSlots, getRelegationIndex } from '@/lib/league-standings'
import { normalizeTeamDisplayName } from '@/lib/team-name'
import { buildCoachHistory, shortSeasonValue } from '@/lib/coach-match-probability'
import { MatchProbability } from '@/components/match-probability'
import { MatchDiscipline } from '@/components/match-discipline'
import { DisciplinePanel } from '@/components/discipline-panel'
import { TeamSeasonHoverCard } from '@/components/team-season-hover-card'
import { calculateDiscipline, type DisciplineBaseline, type DisciplinePlayer, type MatchCards } from '@/lib/discipline'

type Player = { id: string; name: string; initials: string; color: string }
type TournamentGroup = 'A' | 'B' | 'C' | 'D'
type PlayerStat = { id: string; name: string; goals: number; assists: number; penalties: number; yellowCards: number; redCards: number; injuries: number; disciplineBaseline?: DisciplineBaseline }
type StatField = 'goals' | 'assists' | 'penalties' | 'yellowCards' | 'redCards' | 'injuries'
type BracketMatch = { home: string; away: string; homeGoals: string; awayGoals: string; secondLegHomeGoals?: string; secondLegAwayGoals?: string; homePenalties?: string; awayPenalties?: string; date?: string; firstLegDate?: string; secondLegDate?: string; status?: 'played' | 'upcoming'; cards?: MatchCards[]; secondLegCards?: MatchCards[] }
type CopaBracket = { semifinal1: BracketMatch; semifinal2: BracketMatch; final: BracketMatch }
type CopaVisualBracket = { round16: BracketMatch[]; quarterfinals: BracketMatch[]; semifinals: BracketMatch[]; final: BracketMatch }
const createEmptyBracketMatch = (): BracketMatch => ({ home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' })
const createSingleFinalBracket = (): CopaVisualBracket => ({ round16: [], quarterfinals: [], semifinals: [], final: createEmptyBracketMatch() })
const createQuarterfinalsFinalBracket = (): CopaVisualBracket => ({ round16: [], quarterfinals: Array.from({ length: 4 }, createEmptyBracketMatch), semifinals: Array.from({ length: 2 }, createEmptyBracketMatch), final: createEmptyBracketMatch() })
const createFullBracket = (): CopaVisualBracket => ({ round16: Array.from({ length: 4 }, createEmptyBracketMatch), quarterfinals: Array.from({ length: 4 }, createEmptyBracketMatch), semifinals: Array.from({ length: 2 }, createEmptyBracketMatch), final: createEmptyBracketMatch() })
const ELIMINATION_TOURNAMENTS = new Set(['Copa América', 'Eurocopa', 'Community Shield', 'Supercopa de España', 'Supercoppa Italiana', 'Supercopa SuperLiga', 'UEFA Super Cup', 'FA Cup', 'Copa Argentina', 'Supercopa Argentina', 'Copa del Rey', 'Coppa Italia', 'Copa SuperLiga', 'Copa do Brasil', 'Supercopa Rei', 'Copa Sudamericana', 'Supercopa Sudamericana', 'Champions League', 'Europa League', 'UEFA Champions League', 'Libertadores', 'Sudamericana', 'Recopa Sudamericana', 'Mundial de Clubes', 'Mundial'])
const getBracketTeamProgress = (bracket: CopaVisualBracket, competition: string) => {
  const progress = new Map<string, number>()
  const rounds: Array<[keyof CopaVisualBracket, number]> = [['round16', 1], ['quarterfinals', 2], ['semifinals', 3], ['final', 4]]

  for (const [round, stage] of rounds) {
    const roundMatches = bracket[round]
    const matches = Array.isArray(roundMatches) ? roundMatches : [roundMatches]

    for (const match of matches) {
      if (!match) continue
      for (const teamId of [match.home, match.away]) {
        if (teamId) progress.set(teamId, Math.max(progress.get(teamId) ?? 0, stage))
      }

      if (match.homeGoals === '' || match.awayGoals === '') continue
      const isTwoLegTie = ['Champions League', 'Europa League', 'UEFA Champions League', 'Libertadores', 'Sudamericana'].includes(competition) && round !== 'final'
      if (isTwoLegTie && (match.secondLegHomeGoals == null || match.secondLegHomeGoals === '' || match.secondLegAwayGoals == null || match.secondLegAwayGoals === '')) continue
      const homeGoals = Number(match.homeGoals) + (isTwoLegTie ? Number(match.secondLegAwayGoals) : 0)
      const awayGoals = Number(match.awayGoals) + (isTwoLegTie ? Number(match.secondLegHomeGoals) : 0)
      let winner = homeGoals > awayGoals ? match.home : awayGoals > homeGoals ? match.away : ''

      if (!winner && homeGoals === awayGoals && match.homePenalties != null && match.awayPenalties != null && match.homePenalties !== '' && match.awayPenalties !== '') {
        const homePenalties = Number(match.homePenalties)
        const awayPenalties = Number(match.awayPenalties)
        winner = homePenalties > awayPenalties ? match.home : awayPenalties > homePenalties ? match.away : ''
      }

      if (winner) {
        const winnerProgress = stage === 4 ? 5 : stage + 1
        progress.set(winner, Math.max(progress.get(winner) ?? 0, winnerProgress))
      }
    }
  }

  return progress
}
type Match = { id: number; home: string; away: string; homeGoals: number; awayGoals: number; date: string; round: string; videoUrl?: string; status?: 'played' | 'upcoming'; cards?: MatchCards[] }
type BracketRound = 'round16' | 'quarterfinals' | 'semifinals' | 'final'
type BracketDisciplineFixture = { id: number; round: BracketRound; index: number; leg: 1 | 2; home: string; away: string; date?: string; cards: MatchCards[]; status: 'played' | 'upcoming' }
const BRACKET_DISCIPLINE_ID_BASE = 1_000_000_000
function bracketDisciplineId(scope: string, roundIndex: number, index: number, leg: 1 | 2 = 1) {
  let hash = 0
  for (const character of scope) hash = (hash * 31 + character.charCodeAt(0)) >>> 0
  return BRACKET_DISCIPLINE_ID_BASE + (hash % 100_000) * 100_000 + roundIndex * 10_000 + index * 2 + (leg - 1)
}
const TWO_LEG_TOURNAMENTS = new Set(['Champions League', 'Europa League', 'UEFA Champions League', 'Libertadores', 'Sudamericana'])
const BRACKET_ROUNDS: Array<{ key: BracketRound; label: string }> = [
  { key: 'round16', label: 'Octavos' },
  { key: 'quarterfinals', label: 'Cuartos' },
  { key: 'semifinals', label: 'Semifinales' },
  { key: 'final', label: 'Final' },
]

function getBracketDisciplineFixtures(bracket: CopaVisualBracket, competition: string, scope = competition): BracketDisciplineFixture[] {
  return BRACKET_ROUNDS.flatMap(({ key, label }, roundIndex) => {
    const source = bracket[key]
    const matches = Array.isArray(source) ? source : [source]
    const twoLegs = TWO_LEG_TOURNAMENTS.has(competition) && key !== 'final'
    return matches.flatMap((match, index) => {
      if (!match?.home || !match.away) return []
      const firstLegPlayed = match.homeGoals != null && match.homeGoals !== '' && match.awayGoals != null && match.awayGoals !== ''
      const firstLeg: BracketDisciplineFixture = {
        id: bracketDisciplineId(scope, roundIndex, index),
        round: key,
        index,
        leg: 1,
        home: match.home,
        away: match.away,
        date: match.firstLegDate ?? match.date,
        cards: match.cards ?? [],
        status: firstLegPlayed ? 'played' : 'upcoming',
      }
      if (!twoLegs) return [firstLeg]
      const secondLegPlayed = match.secondLegHomeGoals != null && match.secondLegHomeGoals !== '' && match.secondLegAwayGoals != null && match.secondLegAwayGoals !== ''
      const secondLeg: BracketDisciplineFixture = {
        id: firstLeg.id + 1,
        round: key,
        index,
        leg: 2,
        home: match.away,
        away: match.home,
        date: match.secondLegDate,
        cards: match.secondLegCards ?? [],
        status: secondLegPlayed ? 'played' : 'upcoming',
      }
      return [firstLeg, secondLeg]
    })
  })
}

function highlightAbandonment(text: string | undefined) {
  if (!text) return text
  return text.split(/(abandono)/gi).map((part, index) =>
    /^abandono$/i.test(part) ? <span key={`${index}-${part}`} className="text-red-400">{part}</span> : part,
  )
}

type TournamentStateSnapshot = { players?: Player[]; matches?: Match[]; playerStats?: Record<string, PlayerStat[]>; teamGroups?: Record<string, TournamentGroup>; copaBracket?: CopaBracket; copaVisualBracket?: CopaVisualBracket; copaChampion?: string }

const normalizeTeam = <T extends { name: string }>(team: T): T => ({ ...team, name: normalizeTeamDisplayName(team.name) })
const normalizeDisciplineIdentity = (value: string) => normalizeTeamDisplayName(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const normalizeTournamentStates = <T extends { players?: Player[] }>(states: Record<string, T>): Record<string, T> => {
  const normalized = Object.fromEntries(Object.entries(states).map(([key, state]) => [key, { ...state, ...(Array.isArray(state.players) ? { players: state.players.map(normalizeTeam) } : {}) }])) as Record<string, T>
  for (const tournament of NATIONAL_TEAM_SEASON_TOURNAMENTS) {
    const seasonKey = `${tournament}::2026/2027`
    if (!normalized[seasonKey] && normalized[tournament]) normalized[seasonKey] = normalized[tournament]
  }
  return normalized
}
const normalizeCoachTeams = (teams: CoachTeams): CoachTeams => Object.fromEntries(Object.entries(teams).map(([coach, coachTeams]) => [coach, coachTeams.map(normalizeTeam)]))

const getTournamentGroupLabels = (tournament: string): TournamentGroup[] => ['Champions League', 'Libertadores'].includes(tournament) ? ['A', 'B', 'C', 'D'] : ['Copa América', 'Eurocopa'].includes(tournament) ? ['A', 'B'] : []
const getDefaultTeamGroups = (tournament: string, players: Player[]): Record<string, TournamentGroup> => {
  const groupLabels = getTournamentGroupLabels(tournament)
  return Object.fromEntries(players.map((player, index) => [player.id, ['Champions League', 'Libertadores'].includes(tournament) ? groupLabels[index % groupLabels.length] : index < Math.ceil(players.length / 2) ? 'A' : 'B'])) as Record<string, TournamentGroup>
}

const initialPlayers: Player[] = [
  { id: 'racing', name: 'Racing', initials: 'RC', color: 'bg-sky-500' },
  { id: 'river', name: 'River Plate', initials: 'RP', color: 'bg-rose-500' },
  { id: 'boca', name: 'Boca Juniors', initials: 'BJ', color: 'bg-amber-500' },
  { id: 'independiente', name: 'Independiente', initials: 'IN', color: 'bg-red-500' },
  { id: 'san-lorenzo', name: 'San Lorenzo', initials: 'SL', color: 'bg-indigo-500' },
  { id: 'estudiantes', name: 'Estudiantes', initials: 'ES', color: 'bg-violet-500' },
  { id: 'newells', name: "Newell's", initials: 'N', color: 'bg-orange-500' },
]

const initialMatches: Match[] = [
  { id: 1, home: 'racing', away: 'river', homeGoals: 3, awayGoals: 1, date: 'Hoy, 22:15', round: 'Fecha 4', status: 'played' },
  { id: 2, home: 'boca', away: 'independiente', homeGoals: 2, awayGoals: 2, date: 'Ayer, 23:00', round: 'Fecha 4', status: 'played' },
  { id: 3, home: 'san-lorenzo', away: 'estudiantes', homeGoals: 1, awayGoals: 0, date: 'Ayer, 22:30', round: 'Fecha 4', status: 'played' },
  { id: 4, home: 'newells', away: 'racing', homeGoals: 0, awayGoals: 2, date: '12 Jun, 22:00', round: 'Fecha 3', status: 'played' },
]

const premierLeague2026Players: Player[] = [
  { id: 'nottingham-forest', name: 'Nottingham Forest', initials: 'FOR', color: 'bg-red-700' },
  { id: 'manchester-united', name: 'Manchester United', initials: 'MUN', color: 'bg-red-600' },
  { id: 'arsenal', name: 'Arsenal', initials: 'ARS', color: 'bg-red-500' },
  { id: 'manchester-city', name: 'Manchester City', initials: 'MCI', color: 'bg-sky-500' },
  { id: 'chelsea', name: 'Chelsea', initials: 'CHE', color: 'bg-blue-700' },
  { id: 'aston-villa', name: 'Aston Villa', initials: 'AVL', color: 'bg-indigo-800' },
  { id: 'liverpool', name: 'Liverpool', initials: 'LIV', color: 'bg-red-800' },
  { id: 'crystal-palace', name: 'Crystal Palace', initials: 'CRY', color: 'bg-blue-800' },
]

const premierLeague2026Matches: Match[] = [
  ['Nottingham Forest', 'Manchester United', 1], ['Arsenal', 'Manchester City', 1], ['Chelsea', 'Aston Villa', 1], ['Liverpool', 'Crystal Palace', 1],
  ['Manchester United', 'Crystal Palace', 2], ['Aston Villa', 'Liverpool', 2], ['Manchester City', 'Chelsea', 2], ['Nottingham Forest', 'Arsenal', 2],
  ['Manchester United', 'Arsenal', 3], ['Chelsea', 'Nottingham Forest', 3], ['Liverpool', 'Manchester City', 3], ['Crystal Palace', 'Aston Villa', 3],
  ['Manchester United', 'Aston Villa', 4], ['Manchester City', 'Crystal Palace', 4], ['Nottingham Forest', 'Liverpool', 4], ['Arsenal', 'Chelsea', 4],
  ['Chelsea', 'Manchester United', 5], ['Liverpool', 'Arsenal', 5], ['Crystal Palace', 'Nottingham Forest', 5], ['Aston Villa', 'Manchester City', 5],
  ['Manchester United', 'Manchester City', 6], ['Nottingham Forest', 'Aston Villa', 6], ['Arsenal', 'Crystal Palace', 6], ['Chelsea', 'Liverpool', 6],
  ['Liverpool', 'Manchester United', 7], ['Crystal Palace', 'Chelsea', 7], ['Aston Villa', 'Arsenal', 7], ['Manchester City', 'Nottingham Forest', 7],
].map(([home, away, round], index) => ({ id: 2701 + index, home: String(home).toLowerCase().replace(/[^a-z0-9]+/g, '-'), away: String(away).toLowerCase().replace(/[^a-z0-9]+/g, '-'), homeGoals: 0, awayGoals: 0, date: 'Por definir', round: `Jornada ${round}`, status: 'upcoming' as const }))

const tournamentData: Record<string, { players: Player[]; matches: Match[] }> = {
  'Premier League::2026/2027': { players: premierLeague2026Players, matches: premierLeague2026Matches },
  'Community Shield': { players: premierLeague2026Players, matches: [] },
  'Europa League': { players: [], matches: [] },
  'Champions League': {
    players: [
      { id: 'real-madrid', name: 'Real Madrid', initials: 'RM', color: 'bg-slate-500' },
      { id: 'barcelona', name: 'Barcelona', initials: 'FCB', color: 'bg-blue-600' },
      { id: 'bayern', name: 'Bayern Munich', initials: 'BM', color: 'bg-red-600' },
      { id: 'liverpool', name: 'Liverpool', initials: 'LIV', color: 'bg-red-800' },
      { id: 'psg', name: 'PSG', initials: 'PSG', color: 'bg-indigo-700' },
      { id: 'inter', name: 'Inter', initials: 'INT', color: 'bg-blue-800' },
    ],
    matches: [
      { id: 11, home: 'real-madrid', away: 'barcelona', homeGoals: 2, awayGoals: 1, date: 'Hoy, 22:15', round: 'Semifinal' },
      { id: 12, home: 'bayern', away: 'psg', homeGoals: 3, awayGoals: 2, date: 'Ayer, 23:00', round: 'Semifinal' },
      { id: 13, home: 'liverpool', away: 'inter', homeGoals: 1, awayGoals: 1, date: '12 Jun, 22:00', round: 'Cuartos' },
    ],
  },
  Mundial: {
    players: [
      { id: 'argentina', name: 'Argentina', initials: 'ARG', color: 'bg-sky-500' },
      { id: 'brasil', name: 'Brasil', initials: 'BRA', color: 'bg-yellow-500' },
      { id: 'francia', name: 'Francia', initials: 'FRA', color: 'bg-blue-700' },
      { id: 'alemania', name: 'Alemania', initials: 'ALE', color: 'bg-slate-700' },
      { id: 'espana', name: 'España', initials: 'ESP', color: 'bg-red-500' },
      { id: 'inglaterra', name: 'Inglaterra', initials: 'ING', color: 'bg-blue-500' },
    ],
    matches: [
      { id: 21, home: 'argentina', away: 'brasil', homeGoals: 2, awayGoals: 0, date: 'Hoy, 21:00', round: 'Fecha 2' },
      { id: 22, home: 'francia', away: 'alemania', homeGoals: 1, awayGoals: 1, date: 'Ayer, 22:00', round: 'Fecha 2' },
      { id: 23, home: 'espana', away: 'inglaterra', homeGoals: 3, awayGoals: 2, date: '12 Jun, 20:00', round: 'Fecha 1' },
    ],
  },
  Eurocopa: {
    players: [
      { id: 'espana-euro', name: 'España', initials: 'ESP', color: 'bg-red-500' },
      { id: 'italia', name: 'Italia', initials: 'ITA', color: 'bg-blue-600' },
      { id: 'portugal', name: 'Portugal', initials: 'POR', color: 'bg-emerald-600' },
      { id: 'paises-bajos', name: 'Países Bajos', initials: 'PB', color: 'bg-orange-500' },
      { id: 'belgica', name: 'Bélgica', initials: 'BEL', color: 'bg-yellow-600' },
      { id: 'croacia', name: 'Croacia', initials: 'CRO', color: 'bg-red-700' },
    ],
    matches: [
      { id: 31, home: 'espana-euro', away: 'italia', homeGoals: 2, awayGoals: 1, date: 'Hoy, 21:30', round: 'Fecha 3' },
      { id: 32, home: 'portugal', away: 'paises-bajos', homeGoals: 2, awayGoals: 2, date: 'Ayer, 21:00', round: 'Fecha 3' },
      { id: 33, home: 'belgica', away: 'croacia', homeGoals: 0, awayGoals: 1, date: '12 Jun, 19:00', round: 'Fecha 2' },
    ],
  },
  'Copa América': {
    players: [
      { id: 'argentina-ca', name: 'Argentina', initials: 'ARG', color: 'bg-sky-500' },
      { id: 'brasil-ca', name: 'Brasil', initials: 'BRA', color: 'bg-yellow-500' },
      { id: 'uruguay', name: 'Uruguay', initials: 'URU', color: 'bg-sky-700' },
      { id: 'colombia', name: 'Colombia', initials: 'COL', color: 'bg-yellow-600' },
      { id: 'chile', name: 'Chile', initials: 'CHI', color: 'bg-red-600' },
      { id: 'ecuador', name: 'Ecuador', initials: 'ECU', color: 'bg-blue-500' },
    ],
    matches: [
      { id: 41, home: 'argentina-ca', away: 'uruguay', homeGoals: 1, awayGoals: 0, date: 'Hoy, 22:00', round: 'Fecha 4' },
      { id: 42, home: 'brasil-ca', away: 'colombia', homeGoals: 2, awayGoals: 2, date: 'Ayer, 22:30', round: 'Fecha 4' },
      { id: 43, home: 'chile', away: 'ecuador', homeGoals: 1, awayGoals: 2, date: '12 Jun, 20:30', round: 'Fecha 3' },
    ],
  },
}

function getTeamLogo(name: string): string | null {
  const premierLeagueTeams: Record<string, string> = {
    'Manchester United': 'https://resources.premierleague.com/premierleague/badges/t1.png',
    'Manchester City': 'https://resources.premierleague.com/premierleague/badges/t43.png',
    'Liverpool': 'https://resources.premierleague.com/premierleague/badges/t14.png',
    'Arsenal': 'https://resources.premierleague.com/premierleague/badges/t3.png',
    'Chelsea': 'https://resources.premierleague.com/premierleague/badges/t8.png',
    'Tottenham': 'https://resources.premierleague.com/premierleague/badges/t6.png',
    'Aston Villa': 'https://resources.premierleague.com/premierleague/badges/t7.png',
    'Newcastle': 'https://resources.premierleague.com/premierleague/badges/t4.png',
    'Brighton': '/teams/brighton.png',
    'Brighton & Hove Albion': '/teams/brighton.png',
    'Brighton and Hove Albion': '/teams/brighton.png',
    'Brentford': 'https://resources.premierleague.com/premierleague/badges/t130.png',
    'Fulham': 'https://resources.premierleague.com/premierleague/badges/t54.png',
    'West Ham': 'https://resources.premierleague.com/premierleague/badges/t21.png',
    'Everton': 'https://resources.premierleague.com/premierleague/badges/t11.png',
    'Ipswich': 'https://resources.premierleague.com/premierleague/badges/t40.png',
    'Leicester': 'https://resources.premierleague.com/premierleague/badges/t13.png',
    'Bournemouth': 'https://resources.premierleague.com/premierleague/badges/t67.png',
    'Wolverhampton': 'https://resources.premierleague.com/premierleague/badges/t39.png',
    'Crystal Palace': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/imagen_2026-10-31_225457250-ZGm4wXMfxbjUU6Pv0GrGtl58X9a3yR.png',
    'Nottingham Forest': 'https://resources.premierleague.com/premierleague/badges/t17.png',
    'Southampton': 'https://resources.premierleague.com/premierleague/badges/t20.png',
    'Real Madrid': '/teams/real-madrid.png',
    'Barcelona': '/teams/barcelona.png',
    'Atlético de Madrid': '/teams/atletico-madrid.png',
    'Atletico Madrid': '/teams/atletico-madrid.png',
    'Sevilla': '/teams/sevilla.png',
    'Valencia': '/teams/valencia.png',
    'Villarreal': '/teams/villarreal-new.png',
    'Celta': '/teams/celta-vigo.png',
    'Celta de Vigo': '/teams/celta-vigo.png',
    'Celta Vigo': '/teams/celta-vigo.png',
    'RC Celta': '/teams/celta-vigo.png',
    'Rayo': '/teams/rayo-vallecano.png',
    'Rayo Vallecano': '/teams/rayo-vallecano.png',
    'Villarreal CF': '/teams/villarreal-new.png',
    'Espanyol': '/teams/espanyol.png',
    'RCD Espanyol': '/teams/espanyol.png',
    'Espanyol de Barcelona': '/teams/espanyol.png',
    'Athletic Club': '/teams/athletic-club.png',
    'Real Betis': '/teams/real-betis.png',
    'Real Sociedad': '/teams/real-sociedad.png',
    'Inter': '/teams/inter.png',
    'Inter Milan': '/teams/inter.png',
    'Inter Miami': '/teams/inter-miami.png',
    'Inter de Miami': '/teams/inter-miami.png',
    'Inter Miami CF': '/teams/inter-miami.png',
    'Milan': '/teams/milan.png',
    'AC Milan': '/teams/milan.png',
    'Juventus': '/teams/juventus.png',
    'Napoli': '/teams/napoli.png',
    'Marseille': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-obJrD2zi6ihsTjTRDrtXjRN36ZYXeT.png',
    'Borussia Dortmund': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-zB3Gh7SXwKnWxxt7YMaeoelotP3Ubk.png',
    'Dortmund': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-zB3Gh7SXwKnWxxt7YMaeoelotP3Ubk.png',
    'BVB': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-zB3Gh7SXwKnWxxt7YMaeoelotP3Ubk.png',
    'Bayern Munich': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-GOeboXALzs54tgaEl88VAMsl6yhRdj.png',
    'Bayern': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-GOeboXALzs54tgaEl88VAMsl6yhRdj.png',
    'FC Bayern': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-GOeboXALzs54tgaEl88VAMsl6yhRdj.png',
    'PSG': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-oCD29Fm4J94pSAIKMJRBg0rRKhETXP.png',
    'Paris Saint-Germain': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-oCD29Fm4J94pSAIKMJRBg0rRKhETXP.png',
    'Paris SG': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-oCD29Fm4J94pSAIKMJRBg0rRKhETXP.png',
    'Bayer Leverkusen': '/teams/bayer-leverkusen.png',
    'Bayer 04 Leverkusen': '/teams/bayer-leverkusen.png',
    'Leverkusen': '/teams/bayer-leverkusen.png',
    'Bodø/Glimt': '/teams/bodo-glimt.png',
    'Bodo/Glimt': '/teams/bodo-glimt.png',
    'Bodø Glimt': '/teams/bodo-glimt.png',
    'Bodo Glimt': '/teams/bodo-glimt.png',
    'Como': '/teams/como.png',
    'Como 1907': '/teams/como.png',
    'Como FC': '/teams/como.png',
    'Roma': '/teams/roma.png',
    'Lazio': '/teams/lazio.png',
    'Fiorentina': '/teams/fiorentina.png',
    'Torino': '/teams/torino.png',
    'Flamengo': '/teams/flamengo.webp',
    'Palmeiras': '/teams/palmeiras.webp',
    'Corinthians': '/teams/corinthians.png',
    'São Paulo': '/teams/sao-paulo.png',
    'Sao Paulo': '/teams/sao-paulo.png',
    'Santos': '/teams/santos.png',
    'Botafogo': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-oWrOVCF4UWP9SbjGwLxeLpckzGAHTI.png',
    'Atletico Mineiro': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-SIGaMCvYwZ6t14tfgg4ZuC7tRbLoqw.png',
    'Atlético Mineiro': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-SIGaMCvYwZ6t14tfgg4ZuC7tRbLoqw.png',
    'Grêmio': '/teams/gremio.png',
    'Gremio': '/teams/gremio.png',
    'Olimpia': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-GzlgUNliNPfCxijogpbgZlv6GE9p7y.png',
    'Nacional': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-BrqjbTWgOfp4qicueCaUkOPwthGqbc.png',
    'Monterrey': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-Al23vuODdU5FDH4oCVUUKPNSRZSOeQ.png',
    'Internacional': '/teams/internacional.png',
    'Fluminense': '/teams/fluminense.png',
    'Cerro Porteño': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-wHK6bPGscoA6MgE3rHifBEJG6byXcS.png',
    'Deportivo Táchira': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-0p6ddY28yttiE4lM0TizIouqC7bxhI.png',
    'Alianza Lima': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-sWGv9jnXB0nMdc6owdvbhC1svf3p8v.png',
    'Peñarol': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-sVp1IYdpOyJsljEFBYL3rZreFiOr7m.png',
    'The Strongest': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-w3Wf1bJ9zdYUHAKjWAw5ZPd712Yjf1.png',
    'Millonarios': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-P7jbxfzlMsBYMexK5rfp2T4NJhJKQu.png',
    'Colo Colo': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-rnFVLpqK1hcBljaUQ4cKb3a7ketc8A.png',
    'Colo-Colo': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-rnFVLpqK1hcBljaUQ4cKb3a7ketc8A.png',
    'Liga de Quito': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-IoCoXnqePtJvYn7fVND7ltE7pTEiyO.png',
    'LDU Quito': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-IoCoXnqePtJvYn7fVND7ltE7pTEiyO.png',
    'Boca Juniors': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-8uCNzQDn82ZB7M4pIsXu3wLevNapAW.png',
    'Boca': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-8uCNzQDn82ZB7M4pIsXu3wLevNapAW.png',
    'Independiente': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-N89K1UUDmibzIklueZ2CNMjX4uA3Vv.png',
    'Estudiantes': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-rWzjArNerbVUh9mdUuxEh4QJvWga4g.png',
    'Estudiantes de La Plata': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-rWzjArNerbVUh9mdUuxEh4QJvWga4g.png',
    'River Plate': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-VbvFcaiMPiRkC7L3SDYFMjIU1TIhvE.png',
    'River': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-VbvFcaiMPiRkC7L3SDYFMjIU1TIhvE.png',
    'Platense': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-d8V6h74N0Fo9FCFisJmqbUnMIdgeHl.png',
    'San Lorenzo': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-5UGLFqqIzc9vl7FxYtKk4lKvpN1hv9.png',
    'Racing Club': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-JstGPGwpZQK2ME7xcj92bqkbbWhG6W.png',
    'Racing': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-JstGPGwpZQK2ME7xcj92bqkbbWhG6W.png',
    'Vélez Sarsfield': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-Hk8btNE9lOBwrEn7VQ8pjT6yGb3RXH.png',
    'Velez Sarsfield': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-Hk8btNE9lOBwrEn7VQ8pjT6yGb3RXH.png',
    'Vélez': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-Hk8btNE9lOBwrEn7VQ8pjT6yGb3RXH.png',
    'Velez': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-Hk8btNE9lOBwrEn7VQ8pjT6yGb3RXH.png',
  }
  const normalizedName = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/fc | cf$| sc$| ec$| s\.c\.$/g, '').trim()
  if (normalizedName.includes('villarreal')) return '/teams/villarreal-replacement.png'
  if (normalizedName.includes('espanyol')) return '/teams/espanyol.png'
  const matchingTeam = Object.entries(premierLeagueTeams).find(([teamName]) => {
    const normalizedTeamName = teamName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    return normalizedName === normalizedTeamName || normalizedName.includes(normalizedTeamName) || normalizedTeamName.includes(normalizedName)
  })
  return premierLeagueTeams[name] || matchingTeam?.[1] || null
}

function countryFlag(name: string) {
  const teamLogo = getTeamLogo(name)
  if (teamLogo) {
    return <img src={teamLogo} alt="" aria-hidden="true" onError={(event) => { event.currentTarget.style.display = 'none' }} className="mr-2 inline-block size-7 rounded-full object-contain align-middle" />
  }
  
  const flags: Record<string, string> = { 'Argentina': '🇦🇷', 'Brasil': '🇧🇷', 'Uruguay': '🇺🇾', 'Colombia': '🇨🇴', 'Chile': '🇨🇱', 'Ecuador': '🇪🇨', 'Real Madrid': '🇪🇸', 'Barcelona': '🇪🇸', 'Bayern Munich': '🇩🇪', 'Liverpool': '🇬🇧', 'PSG': '🇫🇷', 'Inter': '🇮���', 'Francia': '🇫🇷', 'Alemania': '🇩🇪', 'España': '🇪🇸', 'Inglaterra': '\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E006C}\u{E0061}\u{E006E}\u{E0064}\u{E007F}', 'Perú': '🇵🇪', 'Paraguay': '🇵🇾', 'Bolivia': '🇧🇴', 'Venezuela': '🇻🇪', 'México': '🇲🇽', 'Mexico': '🇲🇽', 'Panamá': '🇵🇦', 'Panama': '🇵🇦', 'Costa Rica': '🇨🇷', 'Estados Unidos': '🇺🇸', 'Canadá': '🇨🇦', 'Canada': '🇨🇦', 'Jap��n': '🇯🇵', 'Japon': '🇯🇵', 'Corea del Sur': '🇰🇷', 'Portugal': '🇵🇹', 'Países Bajos': '🇳🇱', 'Paises Bajos': '🇳🇱', 'Holanda': '🇳🇱', 'Bélgica': '🇧🇪', 'Belgica': '🇧🇪', 'Suiza': '🇨🇭', 'Austria': '🇦🇹', 'Serbia': '🇷🇸', 'Croacia': '🇭🇷', 'Dinamarca': '🇩🇰', 'Suecia': '���🇪' }
  const normalizedName = name.replace(/\s+\(.*\)$/, '')
  if (normalizedName === 'Inglaterra') {
    return <img src="https://flagpedia.net/data/flags/w580/gb-eng.png" alt="Bandera de Inglaterra" aria-hidden="true" className="mr-2 inline-block size-6 rounded-full object-cover align-middle" />
  }
  const flag = flags[normalizedName] ?? '🌐'
  const code = [...flag].map((character) => String.fromCharCode(character.codePointAt(0)! - 0x1f1e6 + 65)).join('').toLowerCase()
  return <img src={code.length === 2 ? `https://flagcdn.com/w40/${code}.png` : '/placeholder.svg'} alt="" aria-hidden="true" className="mr-2 inline-block size-6 rounded-full object-cover align-middle" />
}

function LeagueChampionSimulator({ players, matches, table }: { players: Player[]; matches: Match[]; table: ReturnType<typeof calculateTable> }) {
  const simulationMatches = matches
  const getRoundNumber = (match: Match) => Number(match.round.match(/\d+/)?.[0] ?? 0)
  const roundNumbers = [...new Set(simulationMatches.map(getRoundNumber).filter((round) => round > 0))].sort((a, b) => a - b)
  const [targetId, setTargetId] = useState(players[0]?.id ?? '')
  const [startRound, setStartRound] = useState(roundNumbers[0] ?? 1)
  const [predictions, setPredictions] = useState<Record<number, { home: string; away: string }>>({})
  const matchesFromStart = simulationMatches.filter((match) => getRoundNumber(match) >= startRound)
  const playedBeforeStart = simulationMatches.filter((match) => match.status === 'played' && getRoundNumber(match) < startRound)
  const simulatedMatches = playedBeforeStart.concat(matchesFromStart.filter((match) => predictions[match.id]?.home !== undefined && predictions[match.id]?.home !== '' && predictions[match.id]?.away !== undefined && predictions[match.id]?.away !== '').map((match) => ({ ...match, homeGoals: Number(predictions[match.id].home), awayGoals: Number(predictions[match.id].away), status: 'played' as const })))
  const predictedMatches = matchesFromStart
  const simulatedTable = calculateTable(players, simulatedMatches)
  const updatePrediction = (matchId: number, side: 'home' | 'away', value: string) => setPredictions((current) => ({ ...current, [matchId]: { home: current[matchId]?.home ?? '', away: current[matchId]?.away ?? '', [side]: value.replace(/[^0-9]/g, '').slice(0, 2) } }))
  const lastTrustSignature = useRef('')
  const trustPrediction = () => {
    if (!targetId) return
    const currentPoints = new Map(table.map((team) => [team.id, team.points]))
    let chosen: Record<number, { home: string; away: string }> | null = null
    let fallback: Record<number, { home: string; away: string }> | null = null
    let fallbackRank = Number.POSITIVE_INFINITY
    for (let attempt = 0; attempt < 300; attempt += 1) {
      const candidate: Record<number, { home: string; away: string }> = {}
      matchesFromStart.forEach((match) => {
        if (match.home === targetId) candidate[match.id] = { home: String(1 + Math.floor(Math.random() * 4)), away: String(Math.floor(Math.random() * 2)) }
        else if (match.away === targetId) candidate[match.id] = { home: String(Math.floor(Math.random() * 2)), away: String(1 + Math.floor(Math.random() * 4)) }
        else if (Math.random() < 0.12) {
          const goals = String(Math.floor(Math.random() * 2))
          candidate[match.id] = { home: goals, away: goals }
        } else {
          const homePoints = currentPoints.get(match.home) ?? 0
          const awayPoints = currentPoints.get(match.away) ?? 0
          const homeWins = Math.random() < (homePoints <= awayPoints ? 0.78 : 0.22)
          candidate[match.id] = homeWins ? { home: String(1 + Math.floor(Math.random() * 3)), away: String(Math.floor(Math.random() * 2)) } : { home: String(Math.floor(Math.random() * 2)), away: String(1 + Math.floor(Math.random() * 3)) }
        }
      })
      const candidateMatches = playedBeforeStart.concat(matchesFromStart.map((match) => ({ ...match, homeGoals: Number(candidate[match.id].home), awayGoals: Number(candidate[match.id].away), status: 'played' as const })))
      const candidateTable = calculateTable(players, candidateMatches)
      const candidateRank = candidateTable.findIndex((team) => team.id === targetId)
      const signature = JSON.stringify(candidate)
      if (candidateRank >= 0 && candidateRank < fallbackRank) { fallback = candidate; fallbackRank = candidateRank }
      if (candidateRank === 0 && signature !== lastTrustSignature.current) { chosen = candidate; lastTrustSignature.current = signature; break }
    }
    setPredictions(chosen ?? fallback ?? {})
  }

  return <section className="mb-6 rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-5 shadow-xl">
    <div className="mb-5"><h2 className="text-2xl font-black uppercase tracking-tight">COMO SALIR CAMPEON</h2><p className="mt-1 text-sm font-bold uppercase tracking-wide text-emerald-100">QUIERO SALIR CAMPEON CON:</p></div>
    <div className="grid gap-2 md:grid-cols-2"><label className="text-xs font-bold uppercase tracking-wide text-emerald-100">Equipo<select value={targetId} onChange={(event) => setTargetId(event.target.value)} className="mt-1 block w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-1.5 text-xs font-semibold text-white"><option value="">Elegir equipo</option>{players.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></label><label className="text-xs font-bold uppercase tracking-wide text-emerald-100">Predecir desde jornada<select value={startRound} onChange={(event) => setStartRound(Number(event.target.value))} className="mt-1 block w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-1.5 text-xs font-semibold text-white">{roundNumbers.map((round) => <option key={round} value={round}>Jornada {round}</option>)}</select></label></div>
    <div className="mt-4 grid items-start gap-3 lg:grid-cols-2"><div className="w-fit max-w-full rounded-xl border border-[color:var(--pt-accent)]/70 bg-[color:var(--pt-surface)] p-3 lg:p-2.5"><div className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="font-bold">CALCULO</h3><div className="flex items-center gap-2"><button type="button" onClick={trustPrediction} disabled={!targetId} className="rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-accent)] px-3 py-1.5 text-xs font-black text-white hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50">CONFIO!</button><button type="button" onClick={() => setPredictions({})} className="rounded-lg border border-[color:var(--pt-accent)] px-3 py-1.5 text-xs font-bold text-emerald-100 hover:bg-[color:var(--pt-border)]">Reiniciar</button></div></div>{predictedMatches.length === 0 ? <p className="text-sm text-emerald-100">No hay partidos próximos cargados desde esta jornada.</p> : <div className="grid max-h-72 gap-1.5 overflow-y-auto pr-1 lg:max-h-64">{predictedMatches.map((match) => { const prediction = predictions[match.id] ?? { home: '', away: '' }; return <div key={match.id} className="flex w-fit max-w-full flex-wrap items-center justify-start gap-2 rounded-md border border-[color:var(--pt-border)] bg-[color:var(--pt-panel)] px-2 py-1 lg:py-1"><span className="min-w-0 max-w-[70%] flex-[0_1_auto] break-words text-xs font-semibold lg:text-[11px]">{getPlayerName(players, match.home)} <span className="text-emerald-200">vs</span> {getPlayerName(players, match.away)}</span><div className="flex items-center gap-2"><input aria-label={`Goles de ${getPlayerName(players, match.home)}`} inputMode="numeric" value={prediction.home} onChange={(event) => updatePrediction(match.id, 'home', event.target.value)} placeholder="?" className="h-8 w-9 rounded-md border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] text-center text-sm font-black text-white lg:h-7 lg:w-9 lg:text-xs" /><span className="font-bold">-</span><input aria-label={`Goles de ${getPlayerName(players, match.away)}`} inputMode="numeric" value={prediction.away} onChange={(event) => updatePrediction(match.id, 'away', event.target.value)} placeholder="?" className="h-8 w-9 rounded-md border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] text-center text-sm font-black text-white lg:h-7 lg:w-9 lg:text-xs" /></div></div>})}</div>}</div>
    <div className="overflow-hidden rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-panel)] lg:col-start-2 lg:row-start-1 self-start"><div className="border-b border-[color:var(--pt-accent)] px-4 py-2 text-sm font-black uppercase tracking-wide">Clasificación proyectada</div><table className="w-full text-xs"><thead><tr className="text-left text-emerald-100"><th className="w-8 px-2 py-1.5">#</th><th className="px-2 py-1.5">Equipo</th><th className="w-10 px-1 py-1.5 text-center">PTS</th><th className="w-9 px-1 py-1.5 text-center">PJ</th><th className="w-12 px-1 py-1.5 text-center">GOL</th><th className="w-10 px-1 py-1.5 text-center">+/-</th><th className="w-8 px-1 py-1.5 text-center">G</th><th className="w-8 px-1 py-1.5 text-center">E</th><th className="w-8 px-1 py-1.5 text-center">P</th></tr></thead><tbody>{simulatedTable.map((team, index) => <tr key={team.id} className="border-t border-[color:var(--pt-border)]"><td className="px-2 py-1 font-bold">{index + 1}</td><td className="px-2 py-1 text-center">{countryFlag(team.name)}</td><td className="px-1 py-1 text-center font-black">{team.points}</td><td className="px-1 py-1 text-center">{team.played}</td><td className="px-1 py-1 text-center">{team.gf}:{team.ga}</td><td className="px-1 py-1 text-center font-bold">{team.gd > 0 ? `+${team.gd}` : team.gd}</td><td className="px-1 py-1 text-center">{team.won}</td><td className="px-1 py-1 text-center">{team.drawn}</td><td className="px-1 py-1 text-center">{team.lost}</td></tr>)}</tbody></table></div></div>
  </section>
}

function getPlayerName(players: Player[], id: string) { return players.find((player) => player.id === id)?.name ?? id }

function tournamentDisplayName(tournament: string) {
  if (tournament === 'La Liga') return 'LaLiga'
  if (tournament === 'Copa Sudamericana') return 'Copa Zero'
  if (tournament === 'Supercopa Sudamericana') return 'Supercopa Zero'
  return tournament
}

const SEASON_TOURNAMENTS = new Set(['Premier League', 'FA Cup', 'Community Shield', 'Copa Argentina', 'Supercopa Argentina', 'La Liga', 'Copa del Rey', 'Supercopa de España', 'Serie A', 'Coppa Italia', 'Supercoppa Italiana', 'SuperLiga', 'Copa SuperLiga', 'Supercopa SuperLiga', 'UEFA Super Cup', 'Brasileirao', 'Copa do Brasil', 'Supercopa Rei', 'Liga Profesional Argentina', 'Liga Sudamericana', 'Copa Sudamericana', 'Supercopa Sudamericana', 'Champions League', 'Europa League', 'Libertadores', 'Sudamericana', 'Recopa Sudamericana', 'Copa América', 'Eurocopa'])
const NATIONAL_TEAM_SEASON_TOURNAMENTS = new Set(['Copa América', 'Eurocopa'])
const EMPTY_TOURNAMENTS = new Set(['test', 'Europa League', 'Liga Profesional Argentina', 'Copa Argentina', 'SuperLiga', 'Copa SuperLiga', 'UEFA Super Cup', 'Liga Sudamericana', 'Copa Sudamericana', 'Libertadores', 'Sudamericana', 'Recopa Sudamericana'])
const CUP_BY_LEAGUE: Record<string, string> = { 'Premier League': 'FA Cup', 'Liga Profesional Argentina': 'Copa Argentina', 'La Liga': 'Copa del Rey', 'Serie A': 'Coppa Italia', SuperLiga: 'Copa SuperLiga', Brasileirao: 'Copa do Brasil', 'Liga Sudamericana': 'Copa Sudamericana', 'Champions League': 'Europa League', Libertadores: 'Sudamericana' }
const SUPER_CUP_BY_LEAGUE: Record<string, string> = { 'Liga Profesional Argentina': 'Supercopa Argentina', 'La Liga': 'Supercopa de España', 'Serie A': 'Supercoppa Italiana', SuperLiga: 'Supercopa SuperLiga', Brasileirao: 'Supercopa Rei', 'Liga Sudamericana': 'Supercopa Sudamericana', Libertadores: 'Recopa Sudamericana' }
const SUPER_CUP_LEAGUE: Record<string, string> = Object.fromEntries(Object.entries(SUPER_CUP_BY_LEAGUE).map(([league, superCup]) => [superCup, league]))
const SINGLE_FINAL_TOURNAMENTS = new Set(['Community Shield', 'Supercopa de España', 'Supercoppa Italiana', 'Supercopa SuperLiga', 'UEFA Super Cup', 'Supercopa Argentina', 'Supercopa Rei', 'Supercopa Sudamericana', 'Recopa Sudamericana'])
const CHAMPIONS_LEAGUE_ICON_URL = 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-oasYh6jLRwzebDAznpzRaIkcUPmdgZ.png'
const TOURNAMENT_ICON_URLS: Record<string, string> = {
  'Champions League': CHAMPIONS_LEAGUE_ICON_URL,
  'Europa League': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-SSLKpbAUgMbAjtkc9E8btrNNLbTcIk.png',
  'UEFA Super Cup': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-qs0L9nlbAAJYxjItSjKXLZb1YweDAI.png',
  Libertadores: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-JNbzCr8zmuJIhsrvBtJSLf6bOGV1fA.png',
  Sudamericana: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-0tJO1YQQhzpdHCRkzeCH2OpUmz4aWZ.png',
  'Recopa Sudamericana': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/imagen_2026-12-03_113819214-nwWHel4iVMlKjE6vbf4KBy5drpFR93.png',
  'Supercopa Rei': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/imagen_2026-12-04_134829959-8ya7jbLua3IZFNjP2uhiu34FALO0Bm.png',
  'La Liga': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-B3RNhTx030aobmUXt7g0oDlgemP6DA.png',
  'Copa del Rey': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-tHTNA2EtdEqFPnVKcvu7SypiDvMMnv.png',
  'Copa Argentina': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-jeOT5kvnb7xuhms0W0IAI9gptfAxv9.png',
  Brasileirao: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-lJZNICJD1koDllMK3alZNliQfnvohe.png',
  'Copa do Brasil': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-doWa4zdE1BMkL8C3tKNonWhziTZ3B7.png',
  'Supercopa Argentina': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-FMvfWpeRMlt9TBnFpcAdjHigbW3fuF.png',
  'Supercopa de España': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-w7TX23pmPqk7aM6e6KzyBYgdCL40AM.png',
  'Serie A': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-8dIZizJaHp30zoqk5JsC3VG70FDX9R.png',
  'Coppa Italia': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-pqrVupw42dMJdoRZOVUuAsl1Oka10O.png',
  'Supercoppa Italiana': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-plKECjTHPEf6IGW6B4dUG4dDcxhK9C.png',
  'Liga Profesional Argentina': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-AaRbXtXzvGfrQhj1ivarZOeVEzRUL8.png',
  'Liga Sudamericana': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/imagen_2026-12-01_091610227-fIHYXG2AUEwKoDSVmYDpe7ZmjIzmbg.png',
  'Premier League': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-a67gfsEmo8HkEvDlKn7bOJhatcuuCC.png',
  'Copa América': 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/copaamerica-removebg-preview-0xvSe3oHQnsMbIZ1GJtzC2EEX6fQjZ.png',
  Eurocopa: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/imagen_2026-10-25_005104606-removebg-preview-zLkPER9zycualxFx5NZRVGmtxhU3jp.png',
}

function TournamentSidebarIcon({ tournament, className }: { tournament: string; className: string }) {
  const iconUrl = TOURNAMENT_ICON_URLS[tournament]

  return iconUrl ? <img src={iconUrl} alt="" aria-hidden="true" className={`${className} ${tournament === 'UEFA Super Cup' ? 'rounded-full object-cover' : 'rounded-md object-contain'}`} /> : <Trophy className={className} />
}
const SEASONS = ['2024/2025', '2026/2027'] as const
type Season = (typeof SEASONS)[number]
const CANCELLED_SEASONS = new Set(['Serie A::2026/2027', 'Coppa Italia::2026/2027', 'Supercoppa Italiana::2026/2027', 'Recopa Sudamericana::2024/2025', 'Supercopa Rei::2024/2025', 'Supercopa Argentina::2024/2025', 'Supercopa Sudamericana::2024/2025', 'SuperLiga::2024/2025', 'Copa SuperLiga::2024/2025', 'Supercopa SuperLiga::2024/2025'])
function isCancelledSeason(tournament: string, season: Season) {
  return CANCELLED_SEASONS.has(`${tournament}::${season}`)
}
function availableSeasons(tournament: string): readonly Season[] {
  if (NATIONAL_TEAM_SEASON_TOURNAMENTS.has(tournament)) return ['2026/2027']
  return SEASONS.filter((season) => !isCancelledSeason(tournament, season))
}
function latestPlayableSeason(tournament: string): Season {
  const seasons = availableSeasons(tournament)
  return [...seasons].reverse().find((season) => !isCancelledSeason(tournament, season)) ?? seasons[seasons.length - 1]
}
function tournamentStateKey(tournament: string, season: Season) {
  return SEASON_TOURNAMENTS.has(tournament) ? `${tournament}::${season}` : tournament
}

function getTournamentSavedState<T extends { players?: Player[] }>(states: Record<string, T> | undefined, tournament: string, season: Season) {
  const savedState = states?.[tournamentStateKey(tournament, season)] ?? (NATIONAL_TEAM_SEASON_TOURNAMENTS.has(tournament) && season === '2026/2027' ? states?.[tournament] : undefined)
  if (tournament !== 'Champions League' || !savedState?.players?.length) return savedState

  const eurocopaState = states?.[tournamentStateKey('Eurocopa', season)]
  const eurocopaPlayers = eurocopaState?.players ?? tournamentData.Eurocopa.players
  const savedTeamIds = new Set(savedState.players.map(({ id }) => id))
  const isEurocopaRoster = eurocopaPlayers.length === savedState.players.length && eurocopaPlayers.every(({ id }) => savedTeamIds.has(id))

  return isEurocopaRoster ? undefined : savedState
}

export function LeagueDashboard() {
  const defaultTournament = tournamentData['Eurocopa']
  const [players, setPlayers] = useState<typeof defaultTournament.players>([])
  const [matches, setMatches] = useState<typeof defaultTournament.matches>([])
  const [activeTab, setActiveTab] = useState<'overview' | 'matches' | 'players'>('overview')
  const [activeTournament, setActiveTournament] = useState('General')
  const [showDtProfiles, setShowDtProfiles] = useState(false)
  const [activeSeason, setActiveSeason] = useState<Season>('2026/2027')
  const [showPredictor, setShowPredictor] = useState(false)
  const [tableCorners, setTableCorners] = useState<'rounded' | 'square'>('rounded')
  const [theme, setTheme] = useState<'green' | 'black' | 'purple'>('green')
  const [session, setSession] = useState<{ user?: { id: string } } | null>(null)
  const [openTournamentGroups, setOpenTournamentGroups] = useState({ international: false, selections: false })
  const [showForm, setShowForm] = useState(false)
  const [canEdit, setCanEdit] = useState(false)
  const previewHeaders = typeof window !== 'undefined' && (window.location.hostname === 'v0.app' || window.location.hostname === 'v0.dev' || window.location.hostname.endsWith('.v0.app') || window.location.hostname.endsWith('.v0.dev') || window.location.hostname.endsWith('.v0.build')) ? { 'x-v0-preview': '1' } : undefined
  useEffect(() => {
    fetch('/api/access', { cache: 'no-store', headers: previewHeaders })
      .then((response) => response.json())
      .then((payload) => setCanEdit(payload.canEdit === true))
      .catch(() => setCanEdit(false))
  }, [])

  useEffect(() => {
    authClient.getSession().then(({ data }) => setSession(data))
  }, [])

  useEffect(() => {
    if (!session?.user) return
    fetch('/api/preferences', { cache: 'no-store' })
      .then((response) => response.json())
      .then((payload) => {
        if (payload.tableCorners === 'rounded' || payload.tableCorners === 'square') setTableCorners(payload.tableCorners)
        if (payload.theme === 'green' || payload.theme === 'black' || payload.theme === 'purple') setTheme(payload.theme)
      })
      .catch(() => undefined)
  }, [session?.user])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
  }, [theme])

  const changeTheme = (value: 'green' | 'black' | 'purple') => {
    setTheme(value)
    if (session?.user) {
      void fetch('/api/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ theme: value }),
      })
    }
  }

  const changeTableCorners = (value: 'rounded' | 'square') => {
    setTableCorners(value)
    if (session?.user) {
      void fetch('/api/preferences', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tableCorners: value }),
      })
    }
  }

  const [home, setHome] = useState('racing'); const [away, setAway] = useState('river')
  const [homeGoals, setHomeGoals] = useState(''); const [awayGoals, setAwayGoals] = useState('')
  const [matchType, setMatchType] = useState<'played' | 'upcoming'>('played')
  const [matchDate, setMatchDate] = useState('')
  const [matchRound, setMatchRound] = useState('')
  const [matchVideoUrl, setMatchVideoUrl] = useState('')
  const [playerName, setPlayerName] = useState('')
  const [newTeamName, setNewTeamName] = useState('')
  const [newTeamGroup, setNewTeamGroup] = useState<TournamentGroup>('A')
  const [playerStats, setPlayerStats] = useState<Record<string, PlayerStat[]>>({})
  const [coachTeams, setCoachTeams] = useState<CoachTeams>({})
  const [newPlayer, setNewPlayer] = useState({ name: '', goals: '0', assists: '0', penalties: '0', yellowCards: '0', redCards: '0', injuries: '0' })
  const [selectedTeamId, setSelectedTeamId] = useState(defaultTournament.players[0].id)
  const [teamGroups, setTeamGroups] = useState<Record<string, TournamentGroup>>({})
  const [expandedLeaderboard, setExpandedLeaderboard] = useState({ goals: false, assists: false })
  const [copaBracket, setCopaBracket] = useState<CopaBracket>({ semifinal1: { home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' }, semifinal2: { home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' }, final: { home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' } })
  const [copaVisualBracket, setCopaVisualBracket] = useState<CopaVisualBracket>({ round16: Array.from({ length: 4 }, () => ({ home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' })), quarterfinals: Array.from({ length: 4 }, () => ({ home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' })), semifinals: Array.from({ length: 2 }, () => ({ home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' })), final: { home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' } })
  const [copaChampion, setCopaChampion] = useState('')
  const [persistenceLoaded, setPersistenceLoaded] = useState(false)
  const [tournamentStates, setTournamentStates] = useState<Record<string, { players: typeof defaultTournament.players; matches: typeof defaultTournament.matches; playerStats: Record<string, PlayerStat[]>; teamGroups: Record<string, TournamentGroup>; copaBracket: CopaBracket; copaVisualBracket: CopaVisualBracket; copaChampion: string }>>({})
  const tournamentStatesRef = useRef(tournamentStates)
  tournamentStatesRef.current = tournamentStates
  const activeTournamentRef = useRef(activeTournament)
  activeTournamentRef.current = activeTournament
  const activeSeasonRef = useRef(activeSeason)
  activeSeasonRef.current = activeSeason
  const matchesRef = useRef(matches)
  matchesRef.current = matches
  const saveQueueRef = useRef(Promise.resolve())
  const lastSyncedRef = useRef('')
  const lastRemoteVersionRef = useRef('')
  const lastRemoteStateRef = useRef('')
  const localChangeRef = useRef(false)
  const markLocalChange = () => { localChangeRef.current = true }
  const ownSentRef = useRef<string[]>([])
  
  useEffect(() => {
    fetch('/api/league-state').then(async (response) => {
      if (!response.ok) throw new Error(`Persistence read failed: ${response.status}`)
      return response.json()
    }).then((data) => {
      const state = data.state
      if (data.version) lastRemoteVersionRef.current = data.version
      if (state && typeof state === 'object') {
        const remoteTournament = activeTournamentRef.current
        const selectedState: TournamentStateSnapshot = remoteTournament === 'General' || remoteTournament === 'UEFA Champions League' ? { players: [], matches: [] } : (getTournamentSavedState(state.tournamentStates, remoteTournament, activeSeasonRef.current) ?? (remoteTournament === 'Champions League' ? tournamentData['Champions League'] : ((SEASON_TOURNAMENTS.has(remoteTournament) || EMPTY_TOURNAMENTS.has(remoteTournament)) ? { players: [], matches: [] } : state)))
        const sharedState = { ...state }
        const remoteState = stableStringify(sharedState)
        lastSyncedRef.current = remoteState
        lastRemoteStateRef.current = remoteState
        const remotePlayers = Array.isArray(selectedState.players) ? selectedState.players.map(normalizeTeam) : initialPlayers
        const remotePlayerIds = new Set(remotePlayers.map((player: Player) => player.id))
        const remoteMatches = Array.isArray(selectedState.matches) ? selectedState.matches.filter((match: Match) => match.status !== 'upcoming' || (remotePlayerIds.has(match.home) && remotePlayerIds.has(match.away))) : initialMatches
        if (Array.isArray(selectedState.players)) setPlayers(remotePlayers)
        if (Array.isArray(selectedState.matches)) setMatches(remoteMatches)
        if (selectedState.playerStats && typeof selectedState.playerStats === 'object') setPlayerStats(selectedState.playerStats)
        setTeamGroups({ ...getDefaultTeamGroups(remoteTournament, remotePlayers), ...selectedState.teamGroups })
        if (state.tournamentStates && typeof state.tournamentStates === 'object') setTournamentStates(normalizeTournamentStates(state.tournamentStates))
        if (state.coachTeams && typeof state.coachTeams === 'object' && !Array.isArray(state.coachTeams)) setCoachTeams(normalizeCoachTeams(state.coachTeams))
        if (selectedState.copaBracket && typeof selectedState.copaBracket === 'object') setCopaBracket(selectedState.copaBracket)
        if (selectedState.copaVisualBracket && typeof selectedState.copaVisualBracket === 'object') setCopaVisualBracket(selectedState.copaVisualBracket)
        if (typeof selectedState.copaChampion === 'string') setCopaChampion(selectedState.copaChampion)
      }
      setPersistenceLoaded(true)
    }).catch(() => setPersistenceLoaded(true))
  }, [])

  useEffect(() => {
    if (!persistenceLoaded) return
    let cancelled = false
    const applyRemoteState = (payload: { state?: unknown; version?: string }) => {
      if (cancelled || !payload.state || typeof payload.state !== 'object') return
      if (canEdit && localChangeRef.current) return
      if (payload.version) lastRemoteVersionRef.current = payload.version
      const incoming = stableStringify(payload.state)
      const ownIndex = ownSentRef.current.indexOf(incoming)
      if (ownIndex !== -1) {
        ownSentRef.current.splice(ownIndex, 1)
        return
      }
      if (incoming === lastSyncedRef.current) return
      lastSyncedRef.current = incoming
      lastRemoteStateRef.current = incoming
      const state = payload.state as { coachTeams?: CoachTeams; activeTournament?: string; players?: Player[]; matches?: Match[]; playerStats?: Record<string, PlayerStat[]>; teamGroups?: Record<string, TournamentGroup>; tournamentStates?: Record<string, { players?: Player[]; matches?: Match[]; playerStats?: Record<string, PlayerStat[]>; teamGroups?: Record<string, TournamentGroup>; copaBracket?: CopaBracket; copaVisualBracket?: CopaVisualBracket; copaChampion?: string }>; copaBracket?: CopaBracket; copaVisualBracket?: CopaVisualBracket; copaChampion?: string }
      const remoteTournament = activeTournamentRef.current
      const selectedState: TournamentStateSnapshot = remoteTournament === 'General' || remoteTournament === 'UEFA Champions League' ? { players: [], matches: [] } : (getTournamentSavedState(state.tournamentStates, remoteTournament, activeSeasonRef.current) ?? (remoteTournament === 'Champions League' ? tournamentData['Champions League'] : ((SEASON_TOURNAMENTS.has(remoteTournament) || EMPTY_TOURNAMENTS.has(remoteTournament)) ? { players: [], matches: [] } : state)))
      const remotePlayers = Array.isArray(selectedState.players) ? selectedState.players.map(normalizeTeam) : []
      const remotePlayerIds = new Set(remotePlayers.map((player) => player.id))
      const remoteMatches = Array.isArray(selectedState.matches) ? selectedState.matches.filter((match) => match.status !== 'upcoming' || (remotePlayerIds.has(match.home) && remotePlayerIds.has(match.away))) : []
      if (Array.isArray(selectedState.players)) setPlayers(remotePlayers)
      if (Array.isArray(selectedState.matches)) setMatches(remoteMatches)
      if (selectedState.playerStats && typeof selectedState.playerStats === 'object') setPlayerStats(selectedState.playerStats)
      setTeamGroups({ ...getDefaultTeamGroups(remoteTournament, remotePlayers), ...selectedState.teamGroups })
      if (state.tournamentStates && typeof state.tournamentStates === 'object') setTournamentStates(normalizeTournamentStates(state.tournamentStates as typeof tournamentStates))
      setCoachTeams(state.coachTeams && typeof state.coachTeams === 'object' && !Array.isArray(state.coachTeams) ? normalizeCoachTeams(state.coachTeams) : {})
      if (selectedState.copaBracket && typeof selectedState.copaBracket === 'object') setCopaBracket(selectedState.copaBracket)
      if (selectedState.copaVisualBracket && typeof selectedState.copaVisualBracket === 'object') setCopaVisualBracket(selectedState.copaVisualBracket)
      if (typeof selectedState.copaChampion === 'string') setCopaChampion(selectedState.copaChampion)
    }
  const eventSource = new EventSource('/api/league-state?stream=1')
  eventSource.onmessage = (event) => {
  try { applyRemoteState(JSON.parse(event.data)) } catch { /* Ignore malformed realtime events. */ }
  }
  const pollRemoteState = () => {
    fetch('/api/league-state', { cache: 'no-store' })
      .then((response) => response.ok ? response.json() : null)
      .then((payload) => { if (payload) applyRemoteState(payload) })
      .catch(() => undefined)
  }
  const pollTimer = window.setInterval(pollRemoteState, 2000)
  return () => {
  cancelled = true
  eventSource.close()
  window.clearInterval(pollTimer)
  }
  }, [persistenceLoaded, canEdit])

  useEffect(() => {
    if (!canEdit) return
    const currentTournamentState = { players, matches, playerStats, teamGroups, copaBracket, copaVisualBracket, copaChampion }
  const allTournamentStates = { ...tournamentStates, [tournamentStateKey(activeTournament, activeSeason)]: currentTournamentState }
  const sharedState = { players, matches, playerStats, teamGroups, tournamentStates: allTournamentStates, copaBracket, copaVisualBracket, copaChampion, coachTeams }

    if (persistenceLoaded && localChangeRef.current) {
      localChangeRef.current = false
      const payload = JSON.stringify(sharedState)
      const stablePayload = stableStringify(sharedState)
      if (stablePayload === lastRemoteStateRef.current) return
      if (stablePayload !== lastSyncedRef.current) {
        lastSyncedRef.current = stablePayload
        ownSentRef.current = [...ownSentRef.current.slice(-9), stablePayload]
        saveQueueRef.current = saveQueueRef.current
          .catch(() => undefined)
          .then(async () => {
            const response = await fetch('/api/league-state', { method: 'PUT', headers: { 'Content-Type': 'application/json', ...(previewHeaders ?? {}) }, body: payload })
            if (!response.ok) throw new Error(`Persistence failed: ${response.status}`)
          })
          .catch((error) => {
            if (error instanceof TypeError) return
            console.error('[v0] No se pudo guardar el estado:', error)
          })
      }
    }
  }, [activeTournament, activeSeason, players, matches, playerStats, teamGroups, tournamentStates, copaBracket, copaVisualBracket, copaChampion, coachTeams, persistenceLoaded, canEdit])

  const table = useMemo(() => calculateTable(players, matches), [players, matches])
  const seasonTeamStats = useMemo(() => {
    const activeStateKey = tournamentStateKey(activeTournament, activeSeason)
    const states = { ...tournamentStates, [activeStateKey]: { players, matches, copaVisualBracket } }
    const combined: Record<string, { played: number; won: number; drawn: number; points: number; gf: number; ga: number; gd: number }> = {}
    const statsCompetitions = ['Premier League', 'La Liga', 'Serie A', 'SuperLiga', 'Brasileirao', 'Liga Profesional Argentina', 'Liga Sudamericana'].includes(activeTournament) && CUP_BY_LEAGUE[activeTournament]
      ? new Set([activeTournament, CUP_BY_LEAGUE[activeTournament], SUPER_CUP_BY_LEAGUE[activeTournament]])
      : ['Copa América', 'Eurocopa'].includes(activeTournament) ? new Set([activeTournament]) : null
    const normalizeName = (name: string) => normalizeTeamDisplayName(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
    const validScore = (value: unknown) => value !== '' && value != null && Number.isInteger(Number(value)) && Number(value) >= 0
    const update = (name: string, scored: number, conceded: number) => {
      if (!validScore(scored) || !validScore(conceded)) return
      const stats = combined[name] ??= { played: 0, won: 0, drawn: 0, points: 0, gf: 0, ga: 0, gd: 0 }
      stats.played += 1
      stats.gf += scored
      stats.ga += conceded
      stats.gd += scored - conceded
      if (scored > conceded) { stats.won += 1; stats.points += 3 }
      else if (scored === conceded) { stats.drawn += 1; stats.points += 1 }
    }

    for (const [stateKey, state] of Object.entries(states)) {
      const [competition, stateSeason] = stateKey.split('::')
      if (competition === 'General' || competition === 'UEFA Champions League' || !stateSeason || shortSeasonValue(stateSeason) !== shortSeasonValue(activeSeason) || (statsCompetitions && !statsCompetitions.has(competition))) continue
      const teamNames = new Map((state.players ?? []).map((player) => [player.id, normalizeName(player.name)]))
      const recordMatch = (homeId: string, awayId: string, homeGoals: number, awayGoals: number) => {
        const home = teamNames.get(homeId)
        const away = teamNames.get(awayId)
        if (!home || !away || !Number.isFinite(homeGoals) || !Number.isFinite(awayGoals)) return
        update(home, homeGoals, awayGoals)
        update(away, awayGoals, homeGoals)
      }

      for (const match of state.matches ?? []) {
        if (match.status !== 'played' || !validScore(match.homeGoals) || !validScore(match.awayGoals)) continue
        recordMatch(match.home, match.away, Number(match.homeGoals), Number(match.awayGoals))
      }

      const bracket = state.copaVisualBracket
      if (!bracket) continue
      for (const round of ['round16', 'quarterfinals', 'semifinals', 'final'] as const) {
        const roundMatches = bracket[round]
        for (const match of Array.isArray(roundMatches) ? roundMatches : [roundMatches]) {
          if (!match?.home || !match.away || !validScore(match.homeGoals) || !validScore(match.awayGoals)) continue
          recordMatch(match.home, match.away, Number(match.homeGoals), Number(match.awayGoals))
          if (round !== 'final' && ['Champions League', 'Europa League', 'UEFA Champions League', 'Libertadores', 'Sudamericana'].includes(competition) && validScore(match.secondLegHomeGoals) && validScore(match.secondLegAwayGoals)) {
            recordMatch(match.away, match.home, Number(match.secondLegHomeGoals), Number(match.secondLegAwayGoals))
          }
        }
      }
    }

    return combined
  }, [activeSeason, activeTournament, copaVisualBracket, matches, players, tournamentStates])
  const laLigaCopaState = activeTournament === 'La Liga' ? tournamentStates[tournamentStateKey('Copa del Rey', activeSeason)] : undefined
  const laLigaCopaWinner = laLigaCopaState?.players.find((player) => player.id === laLigaCopaState.copaChampion)
  const normalizeClubName = (name: string) => normalizeTeamDisplayName(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  const laLigaCopaChampionId = laLigaCopaWinner ? players.find((player) => player.id === laLigaCopaWinner.id || normalizeClubName(player.name) === normalizeClubName(laLigaCopaWinner.name))?.id ?? laLigaCopaWinner.id : undefined
  const disciplineScope = tournamentStateKey(activeTournament, activeSeason)
  const discipline = useMemo(() => {
    const activeState = { players, matches, playerStats, copaVisualBracket }
    const states = { ...tournamentStates, [disciplineScope]: activeState }
    const combinedMatches: Array<{ id: number; home: string; away: string; round: string; date?: string; competition?: string; status?: 'played' | 'upcoming'; cards?: MatchCards[] }> = []
    const combinedTeams: Record<string, DisciplinePlayer[]> = {}
    const playerAliases: Array<{ teamId: string; playerId: string; canonicalTeamId: string; canonicalPlayerId: string }> = []
    const includedStates = Object.entries(states).filter(([stateKey]) => {
      const [competition, stateSeason] = stateKey.split('::')
      return competition !== 'General' && competition !== 'UEFA Champions League' && (!stateSeason || stateSeason === activeSeason) && (Boolean(stateSeason) || !SEASON_TOURNAMENTS.has(competition) || stateKey === disciplineScope)
    })

    for (const [stateKey, state] of includedStates) {
      const [competition] = stateKey.split('::')
      const teamIdentityById = new Map((state.players ?? []).map((team) => [team.id, normalizeDisciplineIdentity(team.name)]))
      const canonicalPlayerIdByLocalId = new Map<string, string>()

      for (const [teamId, stats] of Object.entries(state.playerStats ?? {})) {
        if (teamIdentityById.size && !teamIdentityById.has(teamId)) continue
        const canonicalTeamId = teamIdentityById.get(teamId) || normalizeDisciplineIdentity(teamId)
        const teamPlayers = combinedTeams[canonicalTeamId] ?? []
        for (const player of stats) {
          const canonicalPlayerId = normalizeDisciplineIdentity(player.name) || player.id
          canonicalPlayerIdByLocalId.set(`${teamId}\u0000${player.id}`, canonicalPlayerId)
          playerAliases.push({ teamId, playerId: player.id, canonicalTeamId, canonicalPlayerId })
          const existing = teamPlayers.find((candidate) => candidate.id === canonicalPlayerId)
          if (existing) {
            existing.yellowCards += player.yellowCards
            existing.redCards += player.redCards
            existing.injuries = (existing.injuries ?? 0) + player.injuries
            if (player.disciplineBaseline) {
              const baseline = existing.disciplineBaseline
              existing.disciplineBaseline = baseline ? {
                yellow: Math.max(baseline.yellow, player.disciplineBaseline.yellow) as 0 | 1,
                suspended: baseline.suspended || player.disciplineBaseline.suspended,
                ignoredMatchIds: [...new Set([...baseline.ignoredMatchIds, ...player.disciplineBaseline.ignoredMatchIds])],
              } : player.disciplineBaseline
            }
          } else {
            teamPlayers.push({ id: canonicalPlayerId, name: player.name, yellowCards: player.yellowCards, redCards: player.redCards, injuries: player.injuries, disciplineBaseline: player.disciplineBaseline })
          }
        }
        combinedTeams[canonicalTeamId] = teamPlayers
      }

      const normalizeCards = (cards: MatchCards[] = []) => cards.map((card) => {
        const canonicalTeamId = teamIdentityById.get(card.teamId) || normalizeDisciplineIdentity(card.teamId)
        return { ...card, teamId: canonicalTeamId, playerId: canonicalPlayerIdByLocalId.get(`${card.teamId}\u0000${card.playerId}`) ?? card.playerId }
      })
      for (const match of state.matches ?? []) {
        const canonicalHome = teamIdentityById.get(match.home) || normalizeDisciplineIdentity(match.home)
        const canonicalAway = teamIdentityById.get(match.away) || normalizeDisciplineIdentity(match.away)
        combinedMatches.push({ id: match.id, home: canonicalHome, away: canonicalAway, round: match.round, date: match.date, competition, status: match.status ?? 'played', cards: normalizeCards(match.cards) })
      }

      if (state.copaVisualBracket) {
        combinedMatches.push(...getBracketDisciplineFixtures(state.copaVisualBracket, competition, stateKey).map((fixture) => ({
          id: fixture.id,
          home: teamIdentityById.get(fixture.home) || normalizeDisciplineIdentity(fixture.home),
          away: teamIdentityById.get(fixture.away) || normalizeDisciplineIdentity(fixture.away),
          round: `${BRACKET_ROUNDS.find(({ key }) => key === fixture.round)?.label ?? fixture.round} ${fixture.index + 1}`,
          date: fixture.date,
          competition,
          status: fixture.status,
          cards: normalizeCards(fixture.cards),
        })))
      }
    }

    const result = calculateDiscipline(combinedMatches, combinedTeams)
    const current = { ...result.current }
    const unverified = { ...result.unverified }
    for (const { teamId, playerId, canonicalTeamId, canonicalPlayerId } of playerAliases) {
      const canonicalKey = `${canonicalTeamId}\u0000${canonicalPlayerId}`
      const localKey = `${teamId}\u0000${playerId}`
      if (result.current[canonicalKey]) current[localKey] = result.current[canonicalKey]
      if (result.unverified[canonicalKey]) unverified[localKey] = true
    }
    return { ...result, current, unverified }
  }, [players, matches, playerStats, copaVisualBracket, tournamentStates, activeSeason, disciplineScope])
  const sharedSuspensions = Object.entries(discipline.suspensions).flatMap(([matchId, suspendedPlayers]) => suspendedPlayers.map((player) => ({ ...player, matchId: Number(matchId) })))
  const playedMatches = matches.filter((match) => match.status === 'played')
  const totalGoals = playedMatches.reduce((sum, match) => sum + match.homeGoals + match.awayGoals, 0)
  const getPlayer = (id: string) => players.find((player) => player.id === id) ?? { name: 'Desconocido', initials: '?', color: 'bg-muted' }
  const handleCopaVisualBracketChange = (nextBracket: React.SetStateAction<CopaVisualBracket>) => { if (!canEdit) return; markLocalChange(); setCopaVisualBracket(nextBracket) }
  const handleCopaChampionChange = (champion: string) => { if (!canEdit) return; markLocalChange(); setCopaChampion(champion) }

  function addMatch(event: React.FormEvent) {
  event.preventDefault()
    if (!canEdit) return
    if (!persistenceLoaded || home === away || !matchDate || !matchRound || homeGoals === '' || awayGoals === '') return

    markLocalChange()
    const newMatch: Match = {
      id: Date.now(), home, away, homeGoals: Number(homeGoals), awayGoals: Number(awayGoals), date: matchDate, round: matchRound, videoUrl: matchVideoUrl.trim() || undefined, status: 'played',
    }
  setMatches((currentMatches) => {
  const hasPlayedMatch = currentMatches.some((match) => match.home === home && match.away === away && match.date === matchDate && match.round === matchRound && match.status === 'played')
      if (hasPlayedMatch) return currentMatches
      const withoutUpcoming = currentMatches.filter((match) => !(match.home === home && match.away === away && match.date === matchDate && match.round === matchRound && match.status === 'upcoming'))
      return [newMatch, ...withoutUpcoming]
    })
    setHomeGoals(''); setAwayGoals(''); setMatchDate(''); setMatchRound(''); setMatchVideoUrl(''); setShowForm(false)
  }

  function addUpcomingMatch(event: React.FormEvent) {
  event.preventDefault()
    if (!canEdit) return
    if (!persistenceLoaded || home === away || !matchDate || !matchRound) return
    markLocalChange()
    const newMatch: Match = { id: Date.now(), home, away, homeGoals: 0, awayGoals: 0, date: matchDate, round: matchRound, status: 'upcoming' }
    setMatches((currentMatches) => currentMatches.some((match) => match.home === home && match.away === away && match.date === matchDate && match.round === matchRound && match.status === 'upcoming') ? currentMatches : [newMatch, ...currentMatches])
    setMatchDate(''); setMatchRound(''); setShowForm(false)
  }

  function openUpcomingForm() {
    if (!canEdit) return
    setMatchType('upcoming')
    setHomeGoals(''); setAwayGoals(''); setMatchDate(''); setMatchRound(''); setShowForm(true)
  }
  function addPlayer(event: React.FormEvent) {
  event.preventDefault()
    if (!canEdit) return
    const name = normalizeTeamDisplayName(playerName.trim())
    const id = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
    if (!name || !id || players.some((player) => player.id === id)) return
    markLocalChange()
    setPlayers((current) => [...current, { id, name, initials: name.slice(0, 2).toUpperCase(), color: 'bg-teal-500' }])
    if (getTournamentGroupLabels(activeTournament).length > 0) setTeamGroups((current) => ({ ...current, [id]: newTeamGroup }))
    setPlayerName('')
  }

  function addTeam(event: React.FormEvent) {
  event.preventDefault()
    if (!canEdit) return
    const name = normalizeTeamDisplayName(newTeamName.trim())
    const id = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
    if (!name || !id || players.some((player) => player.id === id)) return
    const newTeam = { id, name, initials: name.slice(0, 2).toUpperCase(), color: 'bg-teal-500' }
    markLocalChange()
    setPlayers((current) => [...current, newTeam])
    if (getTournamentGroupLabels(activeTournament).length > 0) setTeamGroups((current) => ({ ...current, [id]: newTeamGroup }))
    setSelectedTeamId(id)
    setNewTeamName('')
  }

  function removeTeam(teamId: string) {
  markLocalChange()
    setPlayers((current) => current.filter((player) => player.id !== teamId))
    setPlayerStats((current) => { const next = { ...current }; delete next[teamId]; return next })
    setTeamGroups((current) => { const next = { ...current }; delete next[teamId]; return next })
    setMatches((current) => current.filter((match) => match.home !== teamId && match.away !== teamId))
    if (selectedTeamId === teamId) setSelectedTeamId(players.find((player) => player.id !== teamId)?.id ?? '')
  }

  function removeMatch(matchId: number) {
    if (!canEdit) return
    const removed = matchesRef.current.find((match) => match.id === matchId)
    markLocalChange()
    if (removed?.cards?.length) setPlayerStats((current) => {
      const next = { ...current }
      for (const card of removed.cards ?? []) next[card.teamId] = (next[card.teamId] ?? []).map((player) => player.id === card.playerId ? { ...player, yellowCards: Math.max(0, player.yellowCards - card.yellow), redCards: Math.max(0, player.redCards - card.red), injuries: Math.max(0, player.injuries - (card.injuries ?? 0)) } : player)
      return next
    })
    setMatches((currentMatches) => currentMatches.filter((match) => match.id !== matchId))
  }

  function updateMatchCard(matchId: number, teamId: string, playerId: string, field: 'yellow' | 'red' | 'injuries', value: number) {
    if (!canEdit || !persistenceLoaded) return
    const match = matchesRef.current.find((item) => item.id === matchId && item.status !== 'upcoming')
    const bracketFixture = match ? undefined : getBracketDisciplineFixtures(copaVisualBracket, activeTournament, disciplineScope).find((fixture) => fixture.id === matchId && fixture.status === 'played')
    const fixtureHome = match?.home ?? bracketFixture?.home
    const fixtureAway = match?.away ?? bracketFixture?.away
    if ((!match && !bracketFixture) || (teamId !== fixtureHome && teamId !== fixtureAway) || !(playerStats[teamId] ?? []).some((player) => player.id === playerId)) return
    const existing = (match?.cards ?? bracketFixture?.cards ?? []).find((card) => card.teamId === teamId && card.playerId === playerId)
    const nextValue = Math.max(0, Math.min(field === 'yellow' ? 2 : 1, Math.floor(value)))
    if (!Number.isFinite(nextValue)) return
    const delta = nextValue - (existing?.[field] ?? 0)
    if (!delta) return
    const nextCard = { teamId, playerId, yellow: existing?.yellow ?? 0, red: existing?.red ?? 0, injuries: existing?.injuries ?? 0, [field]: nextValue }
    const updatedCards = [...(match?.cards ?? bracketFixture?.cards ?? []).filter((card) => card.teamId !== teamId || card.playerId !== playerId), ...(nextCard.yellow || nextCard.red || nextCard.injuries ? [nextCard] : [])]
    markLocalChange()
    if (match) {
      setMatches((current) => current.map((item) => item.id === matchId ? { ...item, cards: updatedCards } : item))
    } else if (bracketFixture) {
      setCopaVisualBracket((current) => {
        const source = current[bracketFixture.round]
        const updateMatch = (item: BracketMatch) => ({ ...item, [bracketFixture.leg === 1 ? 'cards' : 'secondLegCards']: updatedCards })
        if (Array.isArray(source)) return { ...current, [bracketFixture.round]: source.map((item, index) => index === bracketFixture.index ? updateMatch(item) : item) }
        return { ...current, [bracketFixture.round]: updateMatch(source) }
      })
    }
    setPlayerStats((current) => ({ ...current, [teamId]: (current[teamId] ?? []).map((player) => { if (player.id !== playerId) return player; const statField = field === 'yellow' ? 'yellowCards' : field === 'red' ? 'redCards' : 'injuries'; return { ...player, [statField]: Math.max(0, player[statField] + delta) } }) }))
  }

  function updateDisciplineBaseline(playerId: string, yellow: 0 | 1, suspended: boolean) {
    if (!canEdit || !persistenceLoaded) return
    markLocalChange()
    const currentTeamName = players.find((team) => team.id === selectedTeamId)?.name
    const states = { ...tournamentStates, [disciplineScope]: { players, matches, playerStats, copaVisualBracket } }
    const ignoredMatchIds = Object.entries(states).flatMap(([stateKey, state]) => {
      const [competition, stateSeason] = stateKey.split('::')
      if (competition === 'General' || competition === 'UEFA Champions League' || (stateSeason && stateSeason !== activeSeason) || (!stateSeason && SEASON_TOURNAMENTS.has(competition) && stateKey !== disciplineScope)) return []
      const teamId = currentTeamName ? state.players?.find((team) => normalizeDisciplineIdentity(team.name) === normalizeDisciplineIdentity(currentTeamName))?.id : selectedTeamId
      if (!teamId) return []
      const matchIds = (state.matches ?? []).filter((match) => match.status !== 'upcoming' && (match.home === teamId || match.away === teamId)).map((match) => match.id)
      const bracketIds = state.copaVisualBracket ? getBracketDisciplineFixtures(state.copaVisualBracket, competition, stateKey).filter((fixture) => fixture.status === 'played' && (fixture.home === teamId || fixture.away === teamId)).map((fixture) => fixture.id) : []
      return [...matchIds, ...bracketIds]
    })
    setPlayerStats((current) => ({ ...current, [selectedTeamId]: (current[selectedTeamId] ?? []).map((player) => player.id === playerId ? { ...player, disciplineBaseline: { yellow, suspended, ignoredMatchIds } } : player) }))
  }

  function addPlayerStat(event: React.FormEvent) {
  event.preventDefault()
    if (!canEdit) return
    const name = newPlayer.name.trim()
    if (!name) return
    markLocalChange()
    const stat: PlayerStat = { id: `${Date.now()}-${name}`, name, goals: Number(newPlayer.goals) || 0, assists: Number(newPlayer.assists) || 0, penalties: Number(newPlayer.penalties) || 0, yellowCards: Number(newPlayer.yellowCards) || 0, redCards: Number(newPlayer.redCards) || 0, injuries: Number(newPlayer.injuries) || 0 }
    setPlayerStats((current) => ({ ...current, [selectedTeamId]: [...(current[selectedTeamId] ?? []), stat] }))
    setNewPlayer({ name: '', goals: '0', assists: '0', penalties: '0', yellowCards: '0', redCards: '0', injuries: '0' })
  }

function updatePlayerStat(teamId: string, statId: string, field: StatField, value: string) {
    markLocalChange()
    setPlayerStats((current) => ({ ...current, [teamId]: (current[teamId] ?? []).map((stat) => stat.id === statId ? { ...stat, [field]: Math.max(0, Number(value) || 0) } : stat) }))
  }

  function removePlayerStat(teamId: string, statId: string) {
  markLocalChange()
    setPlayerStats((current) => ({ ...current, [teamId]: (current[teamId] ?? []).filter((stat) => stat.id !== statId) }))
  }

  function selectTournament(tournament: string) {
    setShowDtProfiles(false)
    markLocalChange()
    setTournamentStates((current) => ({ ...current, [tournamentStateKey(activeTournament, activeSeason)]: { players, matches, playerStats, teamGroups, copaBracket, copaVisualBracket, copaChampion } }))
    const nextSeason = latestPlayableSeason(tournament)
    const dataKey = tournament === 'UEFA Champions League' ? 'Champions League' : tournament === 'Premier League' && nextSeason === '2026/2027' ? 'Premier League::2026/2027' : tournament
    const superCupLeague = SUPER_CUP_LEAGUE[tournament]
    const superCupLeagueDataKey = superCupLeague === 'Premier League' && nextSeason === '2026/2027' ? 'Premier League::2026/2027' : (superCupLeague ?? '')
    const superCupLeagueState = superCupLeague ? (superCupLeague === activeTournament ? { players, matches } : tournamentStatesRef.current[tournamentStateKey(superCupLeague, nextSeason)]) : undefined
    const superCupPlayers = superCupLeague ? (superCupLeagueState?.players ?? tournamentData[superCupLeagueDataKey]?.players) : undefined
    const selected: { players: Player[]; matches: Match[] } = tournament === 'UEFA Champions League' || EMPTY_TOURNAMENTS.has(tournament) ? { players: [], matches: [] } : superCupLeague ? { players: superCupPlayers ?? initialPlayers, matches: [] } : (tournamentData[dataKey] ?? { players: initialPlayers, matches: initialMatches })
    const savedState = tournament === 'UEFA Champions League' ? undefined : getTournamentSavedState(tournamentStatesRef.current, tournament, nextSeason)
    if (savedState?.copaBracket) setCopaBracket(savedState.copaBracket)
    if (savedState?.copaVisualBracket) setCopaVisualBracket(savedState.copaVisualBracket)
    else setCopaVisualBracket(['Europa League', 'Sudamericana'].includes(tournament) ? createQuarterfinalsFinalBracket() : SINGLE_FINAL_TOURNAMENTS.has(tournament) ? createSingleFinalBracket() : createFullBracket())
    setCopaChampion(savedState?.copaChampion ?? '')
    const nextPlayers = savedState?.players ?? selected?.players ?? initialPlayers
    const nextMatches = (savedState?.matches ?? selected?.matches ?? initialMatches).map((match) => ({ ...match, status: match.status ?? 'played' as const }))
    setActiveTournament(tournament)
    setActiveSeason(nextSeason)
    setPlayers(nextPlayers)
    setMatches(nextMatches)
    const firstPlayerId = nextPlayers[0]?.id ?? ''
    const secondPlayerId = nextPlayers[1]?.id ?? firstPlayerId
    setHome(firstPlayerId)
    setAway(secondPlayerId)
    setSelectedTeamId(firstPlayerId)
    const nextGroups = { ...getDefaultTeamGroups(tournament, nextPlayers), ...savedState?.teamGroups }
    setPlayerStats(savedState?.playerStats ?? {})
    setTeamGroups(nextGroups)
      setActiveTab('overview')
  }

  function selectSeason(season: Season) {
    if (!SEASON_TOURNAMENTS.has(activeTournament) || !availableSeasons(activeTournament).includes(season)) return
    markLocalChange()
    const currentKey = tournamentStateKey(activeTournament, activeSeason)
    const currentState = { players, matches, playerStats, teamGroups, copaBracket, copaVisualBracket, copaChampion }
    const nextTournamentStates = { ...tournamentStatesRef.current, [currentKey]: currentState }
    tournamentStatesRef.current = nextTournamentStates
    setTournamentStates(nextTournamentStates)
    const dataKey = activeTournament === 'UEFA Champions League' ? 'Champions League' : activeTournament === 'Premier League' && season === '2026/2027' ? 'Premier League::2026/2027' : activeTournament
    const superCupLeague = SUPER_CUP_LEAGUE[activeTournament]
    const superCupLeagueDataKey = superCupLeague === 'Premier League' && season === '2026/2027' ? 'Premier League::2026/2027' : (superCupLeague ?? '')
    const superCupPlayers = superCupLeague ? (nextTournamentStates[tournamentStateKey(superCupLeague, season)]?.players ?? tournamentData[superCupLeagueDataKey]?.players) : undefined
    const selected = EMPTY_TOURNAMENTS.has(activeTournament) ? { players: [], matches: [] } : superCupLeague ? { players: superCupPlayers ?? initialPlayers, matches: [] } : tournamentData[dataKey] ?? { players: initialPlayers, matches: initialMatches }
    const savedState = getTournamentSavedState(nextTournamentStates, activeTournament, season)
    if (savedState?.copaBracket) setCopaBracket(savedState.copaBracket)
    else setCopaBracket({ semifinal1: { home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' }, semifinal2: { home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' }, final: { home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' } })
    if (savedState?.copaVisualBracket) setCopaVisualBracket(savedState.copaVisualBracket)
    else setCopaVisualBracket(['Europa League', 'Sudamericana'].includes(activeTournament) ? createQuarterfinalsFinalBracket() : SINGLE_FINAL_TOURNAMENTS.has(activeTournament) ? createSingleFinalBracket() : createFullBracket())
    setCopaChampion(savedState?.copaChampion ?? '')
    const nextPlayers = savedState?.players ?? selected.players ?? initialPlayers
    const nextMatches = (savedState?.matches ?? selected.matches ?? initialMatches).map((match) => ({ ...match, status: match.status ?? 'played' as const }))
    setActiveSeason(season)
    setPlayers(nextPlayers)
    setMatches(nextMatches)
    setPlayerStats(savedState?.playerStats ?? {})
    setTeamGroups({ ...getDefaultTeamGroups(activeTournament, nextPlayers), ...savedState?.teamGroups })
    setActiveTab('overview')
    const firstPlayerId = nextPlayers[0]?.id ?? ''
    setHome(firstPlayerId)
    setAway(nextPlayers[1]?.id ?? firstPlayerId)
    setSelectedTeamId(firstPlayerId)
  }

  const leagueMatches = activeSeason === '2024/2025' && ['Premier League', 'La Liga', 'Serie A', 'SuperLiga', 'Brasileirao', 'Liga Profesional Argentina', 'Liga Sudamericana'].includes(activeTournament)
    ? matches.map((match) => {
      const date = match.date
      if (!/\d/.test(date) || /\b(?:19|20)\d{2}\b/.test(date)) return match
      const timeSeparator = date.search(/,\s*\d{1,2}:\d{2}\b/)
      return { ...match, date: timeSeparator === -1 ? `${date} 2024` : `${date.slice(0, timeSeparator)} 2024${date.slice(timeSeparator)}` }
    })
    : matches
  const coachHistory = useMemo(() => buildCoachHistory(coachTeams, {
    ...tournamentStates,
    ...(SEASON_TOURNAMENTS.has(activeTournament) ? { [tournamentStateKey(activeTournament, activeSeason)]: { players, matches, copaVisualBracket } } : {}),
  }), [coachTeams, tournamentStates, activeTournament, activeSeason, players, matches, copaVisualBracket])
  const activeLeague = SUPER_CUP_LEAGUE[activeTournament] ?? (activeTournament === 'Community Shield' ? 'Premier League' : CUP_BY_LEAGUE[activeTournament] ? activeTournament : Object.entries(CUP_BY_LEAGUE).find(([, cup]) => cup === activeTournament)?.[0])
  const linkedCup = activeLeague ? CUP_BY_LEAGUE[activeLeague] : undefined
  const linkedSuperCup = activeLeague ? SUPER_CUP_BY_LEAGUE[activeLeague] : undefined
  const knownPlayerNames = useMemo(() => {
    const savedNames = Object.values(tournamentStates).flatMap((state) => Object.values(state.playerStats ?? {}).flatMap((stats) => stats.map((stat) => stat.name)))
    const currentNames = Object.values(playerStats).flatMap((stats) => stats.map((stat) => stat.name))
    const uniqueNames = new Map<string, string>()
    for (const name of [...savedNames, ...currentNames]) {
      const trimmedName = name.trim()
      if (trimmedName) uniqueNames.set(trimmedName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase(), trimmedName)
    }
    return [...uniqueNames.values()].sort((left, right) => left.localeCompare(right))
  }, [playerStats, tournamentStates])

  return (
    <div className="football-background min-h-screen text-white">
      <header className="sticky top-0 z-50 border-b-0 bg-transparent text-white">
        <div className="flex w-full items-center justify-between px-0 py-3">
          <button onClick={() => selectTournament('General')} className="flex items-center cursor-pointer hover:opacity-80 transition-opacity"><img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/pes6qmegusta-tNntMKA1i3DQVIlxMBiR5m5u0VXTtm.png" alt="PES 6 que me gusta" className="h-24 w-auto max-w-[500px] object-contain sm:h-28" /></button>
          <div className="flex items-center gap-2 pr-4 sm:pr-6"><div className="flex flex-col items-end gap-1.5"><div className="flex items-center gap-1 rounded-lg border border-white/25 bg-white/10 p-1" role="group" aria-label="Tema de colores de la página"><button type="button" aria-label="Tema verde" title="Tema verde" aria-pressed={theme === 'green'} onClick={() => changeTheme('green')} className={`rounded-md p-1.5 transition-colors ${theme === 'green' ? 'bg-white/25' : 'hover:bg-white/10'}`}><span className="block size-4 rounded-sm border border-[#55d6a4] bg-[#004a34]" /></button><button type="button" aria-label="Tema negro" title="Tema negro" aria-pressed={theme === 'black'} onClick={() => changeTheme('black')} className={`rounded-md p-1.5 transition-colors ${theme === 'black' ? 'bg-white/25' : 'hover:bg-white/10'}`}><span className="block size-4 rounded-sm border border-[#d9d9d9] bg-[#0a0a0a]" /></button></div><div className="flex items-center gap-1 rounded-lg border border-white/25 bg-white/10 p-1" role="group" aria-label="Estilo de esquinas de las tablas"><button type="button" aria-label="Esquinas redondeadas" title="Esquinas redondeadas" aria-pressed={tableCorners === 'rounded'} onClick={() => changeTableCorners('rounded')} className={`rounded-md p-1.5 transition-colors ${tableCorners === 'rounded' ? 'bg-white/25 text-white' : 'text-emerald-100 hover:bg-white/10'}`}><Circle className="size-4" /></button><button type="button" aria-label="Esquinas cuadradas" title="Esquinas cuadradas" aria-pressed={tableCorners === 'square'} onClick={() => changeTableCorners('square')} className={`rounded-md p-1.5 transition-colors ${tableCorners === 'square' ? 'bg-white/25 text-white' : 'text-emerald-100 hover:bg-white/10'}`}><Square className="size-4" /></button></div></div>
            <AuthControls />
  {canEdit && !showDtProfiles && <Button variant="outline" size="sm" className="border-white/25 bg-white/15 text-white backdrop-blur-sm hover:bg-white/25" onClick={() => { setMatchType('played'); setHomeGoals(''); setAwayGoals(''); setMatchDate(''); setMatchRound(''); setShowForm(true) }}><CirclePlus data-icon="inline-start" />Cargar resultado</Button>}
          </div>
        </div>
      </header>
      <main data-active-tab={activeTab} data-table-corners={tableCorners} className="flex min-h-[calc(100vh-81px)] w-full flex-col gap-0 px-0 py-0 lg:flex-row [&_table]:w-full [&_table]:border [&_table]:border-[color:var(--pt-line)]/80 [&_table]:bg-[color:var(--pt-surface)] [&_th]:border [&_th]:border-[color:var(--pt-line)]/55 [&_td]:border [&_td]:border-[color:var(--pt-line)]/40 [&_thead]:bg-[color:var(--pt-head)] [&_tbody_tr]:border-[color:var(--pt-accent)]/50 [&_tbody_tr]:bg-[color:var(--pt-surface)]">
        <aside className="corner-style-surface max-h-[calc(100vh-5rem)] shrink-0 overflow-y-auto border-b border-[color:var(--pt-border)] bg-transparent p-4 lg:h-fit lg:max-h-none lg:overflow-visible lg:w-72 lg:border-b-0 lg:border-r-0 lg:p-3">
          <nav aria-label="Navegación principal y de torneos" className="flex flex-col gap-2">
            <button type="button" aria-current={!showDtProfiles && activeTournament === 'General' ? 'page' : undefined} onClick={() => selectTournament('General')} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold uppercase tracking-wide transition-colors hover:bg-[color:var(--pt-surface)] hover:text-white ${!showDtProfiles && activeTournament === 'General' ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100'}`}><LayoutDashboard className="size-4" />General</button>
            <button type="button" aria-current={showDtProfiles ? 'page' : undefined} onClick={() => setShowDtProfiles(true)} className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold uppercase tracking-wide transition-colors hover:bg-[color:var(--pt-surface)] hover:text-white ${showDtProfiles ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100'}`}><Users className="size-4" />Perfiles DTs</button>
          </nav>
          <div className="flex items-center gap-2 px-3 pb-3 pt-3"><Globe2 className="size-4 text-emerald-200" /><span className="text-sm font-bold uppercase tracking-[0.16em] text-emerald-100">Torneos</span></div>
          <nav aria-label="Navegación de torneos" className="flex flex-col gap-2">
            <button type="button" aria-expanded={openTournamentGroups.international} onClick={() => setOpenTournamentGroups((current) => ({ ...current, international: !current.international }))} className="flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-bold uppercase tracking-wide lg:w-full text-emerald-100 transition-colors hover:bg-[color:var(--pt-surface)] hover:text-white"><span className="flex items-center gap-3"><Trophy className="size-4" />Internacional</span><ChevronDown className={`size-4 transition-transform duration-300 ${openTournamentGroups.international ? 'rotate-180' : ''}`} /></button>
            <div className={`ml-3 overflow-hidden border-l border-[color:var(--pt-accent)]/60 lg:ml-0 lg:max-w-[15rem] pl-2 transition-[max-height,opacity] duration-300 ease-in-out ${openTournamentGroups.international ? 'max-h-96 opacity-100' : 'max-h-0 opacity-0'}`} aria-hidden={!openTournamentGroups.international}>{['Champions League', 'Europa League', 'UEFA Super Cup', 'Libertadores', 'Sudamericana', 'Recopa Sudamericana'].map((tournament) => <button type="button" key={tournament} aria-current={!showDtProfiles && activeTournament === tournament ? 'page' : undefined} onClick={() => selectTournament(tournament)} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm leading-tight transition-all duration-150 active:scale-[0.98] active:brightness-125 ${!showDtProfiles && activeTournament === tournament ? 'bg-[color:var(--pt-border)] font-bold text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-surface)] hover:text-white'}`}><TournamentSidebarIcon tournament={tournament} className="size-5 shrink-0" />{tournamentDisplayName(tournament)}</button>)}</div>
            <button type="button" aria-expanded={openTournamentGroups.selections} onClick={() => setOpenTournamentGroups((current) => ({ ...current, selections: !current.selections }))} className="mt-1 flex w-full items-center justify-between rounded-xl px-3 py-3 text-left text-sm font-bold uppercase tracking-wide lg:w-full text-emerald-100 transition-colors hover:bg-[color:var(--pt-surface)] hover:text-white"><span className="flex items-center gap-3"><Globe2 className="size-4" />Selecciones</span><ChevronDown className={`size-4 transition-transform duration-300 ${openTournamentGroups.selections ? 'rotate-180' : ''}`} /></button>
            <div className={`ml-3 overflow-hidden border-l border-[color:var(--pt-accent)]/60 lg:ml-0 lg:max-w-[15rem] pl-2 transition-[max-height,opacity] duration-300 ease-in-out ${openTournamentGroups.selections ? 'max-h-72 opacity-100' : 'max-h-0 opacity-0'}`} aria-hidden={!openTournamentGroups.selections}>{['Copa América', 'Eurocopa', 'Mundial'].map((tournament) => <button type="button" key={tournament} aria-current={!showDtProfiles && activeTournament === tournament ? 'page' : undefined} onClick={() => selectTournament(tournament)} className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm leading-tight transition-all duration-150 active:scale-[0.98] active:brightness-125 ${!showDtProfiles && activeTournament === tournament ? 'bg-[color:var(--pt-border)] font-bold text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-surface)] hover:text-white'}`}><TournamentSidebarIcon tournament={tournament} className="size-5 shrink-0" />{tournamentDisplayName(tournament)}</button>)}</div>
            {['Premier League', 'La Liga', 'Serie A', 'SuperLiga', 'Brasileirao', 'Liga Profesional Argentina', 'Liga Sudamericana'].map((tournament) => <button type="button" key={tournament} aria-current={!showDtProfiles && activeTournament === tournament ? 'page' : undefined} onClick={() => selectTournament(tournament)} className={`mt-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-bold uppercase tracking-wide transition-colors hover:bg-[color:var(--pt-surface)] hover:text-white ${!showDtProfiles && activeTournament === tournament ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100'}`}><TournamentSidebarIcon tournament={tournament} className="size-5 shrink-0" />{tournamentDisplayName(tournament)}</button>)}
          </nav>
          
        </aside>
        <div className="relative min-w-0 flex-1 px-3 py-7 sm:px-5 lg:px-6 xl:px-8"><div key={showDtProfiles ? 'dt-profiles' : activeTournament} className="tournament-content-enter mx-auto w-full max-w-[1400px]">
        {showDtProfiles ? <DtProfiles coachTeams={coachTeams} tournamentStates={{ ...tournamentStates, ...(SEASON_TOURNAMENTS.has(activeTournament) ? { [tournamentStateKey(activeTournament, activeSeason)]: { players, matches, playerStats, copaVisualBracket, copaChampion } } : {}) }} canEdit={canEdit && persistenceLoaded} teamBadge={countryFlag} tournamentDisplayName={tournamentDisplayName} onChange={(next) => { if (!canEdit || !persistenceLoaded) return; markLocalChange(); setCoachTeams(next) }} /> : <>
        <div className="mb-7 flex flex-col justify-between gap-5 md:flex-row md:items-end"><div><p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">Torneo seleccionado</p><h1 className="flex flex-wrap items-center gap-3 text-3xl font-black tracking-tight sm:text-4xl">{['Libertadores', 'Sudamericana'].includes(activeTournament) && <img src={TOURNAMENT_ICON_URLS[activeTournament]} alt="" aria-hidden="true" className="h-14 w-auto shrink-0 object-contain" />}{activeTournament === 'Supercopa Rei' && <img src={TOURNAMENT_ICON_URLS['Supercopa Rei']} alt="" aria-hidden="true" className="h-14 w-auto shrink-0 object-contain" />}{activeTournament === 'Recopa Sudamericana' && <img src={TOURNAMENT_ICON_URLS['Recopa Sudamericana']} alt="" aria-hidden="true" className="h-14 w-auto shrink-0 object-contain" />}{activeTournament === 'Liga Sudamericana' && <img src={TOURNAMENT_ICON_URLS['Liga Sudamericana']} alt="" aria-hidden="true" className="h-14 w-auto shrink-0 object-contain" />}{activeTournament === 'Community Shield' && <span className="grid h-12 w-28 shrink-0 place-items-center"><img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-B8CzPPRqfWuM7AMmyXhErjmDl2iuzr.png" alt="" aria-hidden="true" className="size-full object-contain" /></span>}{activeTournament === 'FA Cup' && <span className="grid size-12 shrink-0 place-items-center"><img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/imagen_2026-11-21_174713166-removebg-preview-wwcEfh4kkNm2JTRlcHebLuvepdoF9c.png" alt="" aria-hidden="true" className="size-full object-cover" /></span>}{activeTournament === 'La Liga' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-white"><img src={TOURNAMENT_ICON_URLS['La Liga']} alt="" aria-hidden="true" className="size-full object-contain" /></span>}{activeTournament === 'Copa Argentina' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md"><img src={TOURNAMENT_ICON_URLS['Copa Argentina']} alt="" aria-hidden="true" className="size-full object-contain" /></span>}{activeTournament === 'Copa del Rey' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full"><img src={TOURNAMENT_ICON_URLS['Copa del Rey']} alt="" aria-hidden="true" className="size-full object-cover" /></span>}{activeTournament === 'Supercopa de España' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-black"><img src={TOURNAMENT_ICON_URLS['Supercopa de España']} alt="" aria-hidden="true" className="size-full object-cover" /></span>}{activeTournament === 'Serie A' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-white"><img src={TOURNAMENT_ICON_URLS['Serie A']} alt="" aria-hidden="true" className="h-12 w-9 object-contain" /></span>}{activeTournament === 'Liga Profesional Argentina' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md"><img src={TOURNAMENT_ICON_URLS['Liga Profesional Argentina']} alt="" aria-hidden="true" className="h-12 w-9 object-contain" /></span>}{activeTournament === 'Coppa Italia' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-md bg-white"><img src={TOURNAMENT_ICON_URLS['Coppa Italia']} alt="" aria-hidden="true" className="h-12 w-9 object-contain" /></span>}{activeTournament === 'Supercoppa Italiana' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-black"><img src={TOURNAMENT_ICON_URLS['Supercoppa Italiana']} alt="" aria-hidden="true" className="h-12 w-9 object-contain" /></span>}{activeTournament === 'Premier League' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10"><img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-gJgo2l4wnQmn2O8E76FXgCNGUm2uTp.png" alt="" aria-hidden="true" className="size-full object-cover" /></span>}{activeTournament === 'Brasileirao' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full"><img src={TOURNAMENT_ICON_URLS.Brasileirao} alt="" aria-hidden="true" className="size-full object-contain" /></span>}{activeTournament === 'Copa do Brasil' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full"><img src={TOURNAMENT_ICON_URLS['Copa do Brasil']} alt="" aria-hidden="true" className="size-full object-contain" /></span>}{activeTournament === 'Supercopa Argentina' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-black"><img src={TOURNAMENT_ICON_URLS['Supercopa Argentina']} alt="" aria-hidden="true" className="size-full object-contain" /></span>}{activeTournament === 'Copa América' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10"><img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/copaamerica-removebg-preview-0xvSe3oHQnsMbIZ1GJtzC2EEX6fQjZ.png" alt="" aria-hidden="true" className="size-full object-cover" /></span>}{activeTournament === 'Eurocopa' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-white/10"><img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/imagen_2026-10-25_005104606-removebg-preview-zLkPER9zycualxFx5NZRVGmtxhU3jp.png" alt="" aria-hidden="true" className="size-full object-cover" /></span>}{activeTournament === 'Europa League' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-white"><img src={TOURNAMENT_ICON_URLS['Europa League']} alt="" aria-hidden="true" className="size-full object-contain" /></span>}{activeTournament === 'UEFA Super Cup' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full bg-black"><img src={TOURNAMENT_ICON_URLS['UEFA Super Cup']} alt="" aria-hidden="true" className="size-full object-cover" /></span>}{activeTournament === 'Champions League' && <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-full"><img src={CHAMPIONS_LEAGUE_ICON_URL} alt="" aria-hidden="true" className="size-full object-contain" /></span>}{tournamentDisplayName(activeTournament)}{SEASON_TOURNAMENTS.has(activeTournament) && <><select aria-label="Temporada" value={activeSeason} onChange={(event) => selectSeason(event.target.value as Season)} className="h-10 rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] px-3 text-sm font-semibold text-emerald-100 outline-none transition-colors hover:bg-[color:var(--pt-border)] focus:ring-2 focus:ring-[color:var(--pt-line)]">{availableSeasons(activeTournament).map((season) => <option key={season} value={season}>{`${season.slice(2, 4)}/${season.slice(-2)}`}</option>)}</select>{isCancelledSeason(activeTournament, activeSeason) && <span className="text-sm font-black text-red-500">CANCELADO</span>}{['Premier League', 'La Liga'].includes(activeTournament) && <button type="button" aria-expanded={showPredictor} onClick={() => setShowPredictor((visible) => !visible)} className="h-10 rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] px-3 text-sm font-black text-emerald-100 transition-colors hover:bg-[color:var(--pt-border)]">{showPredictor ? 'CERRAR' : 'PREDICT'}</button>}</>}</h1></div><div className="flex flex-col gap-2">{activeLeague && linkedCup && <div className="corner-style-surface flex flex-wrap items-center justify-center gap-2 rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-1" role="group" aria-label="Cambiar entre competiciones"><button type="button" aria-pressed={activeTournament === activeLeague} onClick={() => selectTournament(activeLeague)} className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${activeTournament === activeLeague ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-border)] hover:text-white'}`}>{activeLeague}</button><button type="button" aria-pressed={activeTournament === linkedCup} onClick={() => selectTournament(linkedCup)} className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${activeTournament === linkedCup ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-border)] hover:text-white'}`}>{tournamentDisplayName(linkedCup)}</button>{linkedSuperCup && <button type="button" aria-pressed={activeTournament === linkedSuperCup} onClick={() => selectTournament(linkedSuperCup)} className={`rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${activeTournament === linkedSuperCup ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-border)] hover:text-white'}`}>{tournamentDisplayName(linkedSuperCup)}</button>}{activeLeague === 'Premier League' && <button type="button" aria-pressed={activeTournament === 'Community Shield'} onClick={() => selectTournament('Community Shield')} className={`rounded-lg px-3 py-2 text-sm font-semibold normal-case tracking-normal transition-colors ${activeTournament === 'Community Shield' ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-border)] hover:text-white'}`}>Community Shield</button>}</div>}<div className="corner-style-surface flex flex-wrap items-center gap-2 rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-1"><button type="button" onClick={() => setActiveTab('overview')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${activeTab === 'overview' ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100'}`}><LayoutDashboard className="mr-1 inline size-4" />Resumen</button><button type="button" onClick={() => setActiveTab('matches')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${activeTab === 'matches' ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100'}`}><ListOrdered className="mr-1 inline size-4" />Partidos</button><button type="button" onClick={() => setActiveTab('players')} className={`rounded-lg px-3 py-2 text-sm font-semibold ${activeTab === 'players' ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100'}`}><Shield className="mr-1 inline size-4" />Equipos</button></div></div></div>
        <>
        {showForm && <form onSubmit={matchType === 'upcoming' ? addUpcomingMatch : addMatch} className="mb-6 rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-5 text-white"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">{matchType === 'upcoming' ? 'Agregar próximo partido' : 'Cargar resultado'}</h2><p className="text-xs text-emerald-100">La tabla se actualiza automáticamente.</p></div><button type="button" onClick={() => setShowForm(false)} className="text-emerald-200" aria-label="Cerrar formulario">×</button></div><div className="mb-4 grid gap-3 sm:grid-cols-2"><label className="text-xs font-bold text-emerald-100">Fecha y hora<input type="text" value={matchDate} onChange={(e) => setMatchDate(e.target.value)} placeholder="Ej: 20 Jun, 22:00" className="mt-1 block w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-2.5 text-sm text-white placeholder:text-emerald-200" /></label><label className="text-xs font-bold text-emerald-100">Jornada<input type="text" value={matchRound} onChange={(e) => setMatchRound(e.target.value)} placeholder="Ej: Fecha 5" className="mt-1 block w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-2.5 text-sm text-white placeholder:text-emerald-200" /></label><label className="text-xs font-bold text-emerald-100 sm:col-span-2">Enlace del video (opcional)<input type="url" value={matchVideoUrl} onChange={(e) => setMatchVideoUrl(e.target.value)} placeholder="https://www.youtube.com/watch?v=..." className="mt-1 block w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-2.5 text-sm text-white placeholder:text-emerald-200" /></label></div><div className="grid gap-3 sm:grid-cols-[1fr_auto_1fr_auto] sm:items-end"><label className="text-xs font-bold text-emerald-100">Local<select value={home} onChange={(e) => setHome(e.target.value)} className="mt-1 block w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-2.5 text-sm text-white">{players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><input aria-label="Goles local"  inputMode="numeric" value={homeGoals} onChange={(e) => setHomeGoals(e.target.value)} className="w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-2.5 text-center text-lg font-bold text-white placeholder:text-emerald-200 disabled:cursor-not-allowed disabled:opacity-40 sm:w-16" placeholder="0" /><label className="text-xs font-bold text-emerald-100">Visitante<select value={away} onChange={(e) => setAway(e.target.value)} className="mt-1 block w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-2.5 text-sm text-white">{players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label><div className="flex items-center gap-2"><input aria-label="Goles visitante"  inputMode="numeric"  value={awayGoals} onChange={(e) => setAwayGoals(e.target.value)} className="w-16 rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-2.5 text-center text-lg font-bold text-white placeholder:text-emerald-200" placeholder="0" /><Button type="submit">Guardar</Button></div></div></form>}
        {activeTab === 'overview' && <>{['Premier League', 'La Liga'].includes(activeTournament) && showPredictor && <div className="w-full lg:w-[57.5%]"><LeagueChampionSimulator players={players} matches={matches} table={table} /></div>} {ELIMINATION_TOURNAMENTS.has(activeTournament) && <CopaAmericaBracketVisual players={players} bracket={copaVisualBracket} onChange={handleCopaVisualBracketChange} champion={copaChampion} onChampionChange={handleCopaChampionChange} competition={activeTournament} />}<><div className={`grid items-start gap-5 ${['Champions League', 'Libertadores'].includes(activeTournament) ? '' : 'lg:grid-cols-2'}`}><div>{['Community Shield', 'Supercopa de España', 'Supercoppa Italiana', 'Supercopa SuperLiga', 'FA Cup', 'Copa Argentina', 'Supercopa Argentina', 'Copa del Rey', 'Coppa Italia', 'Copa SuperLiga', 'Copa do Brasil', 'Supercopa Rei', 'Copa Sudamericana', 'Europa League', 'UEFA Super Cup', 'Sudamericana', 'Recopa Sudamericana'].includes(activeTournament) ? <PlayerLeaderboards players={players} table={table} playerStats={playerStats} bracket={copaVisualBracket} competition={activeTournament} expanded={expandedLeaderboard} stacked onToggle={(key) => setExpandedLeaderboard((current) => ({ ...current, [key]: !current[key] }))} /> : getTournamentGroupLabels(activeTournament).length > 0 ? <CopaAmericaGroups table={table} teamGroups={teamGroups} groupLabels={getTournamentGroupLabels(activeTournament)} competition={activeTournament} season={activeSeason} seasonStats={seasonTeamStats} /> : activeTournament === 'UEFA Super Cup' ? null : <StandingsTable table={table} competition={activeTournament} season={activeSeason} copaChampionId={laLigaCopaChampionId} seasonStats={seasonTeamStats} />}</div><MatchdayCard matches={leagueMatches} players={players} bracket={copaVisualBracket} competition={activeTournament} season={activeSeason} disciplineScope={disciplineScope} coachTeams={coachTeams} coachHistory={coachHistory} playerStats={playerStats} suspensions={discipline.suspensions} sharedSuspensions={sharedSuspensions} unverified={discipline.unverified} canEdit={canEdit && persistenceLoaded} onCardChange={updateMatchCard} /></div>{!['Community Shield', 'Supercopa de España', 'Supercoppa Italiana', 'Supercopa SuperLiga', 'FA Cup', 'Copa Argentina', 'Supercopa Argentina', 'Copa del Rey', 'Coppa Italia', 'Copa SuperLiga', 'Copa do Brasil', 'Supercopa Rei', 'Copa Sudamericana', 'Europa League', 'UEFA Super Cup', 'Sudamericana', 'Recopa Sudamericana'].includes(activeTournament) && <PlayerLeaderboards players={players} table={table} playerStats={playerStats} bracket={copaVisualBracket} competition={activeTournament} expanded={expandedLeaderboard} onToggle={(key) => setExpandedLeaderboard((current) => ({ ...current, [key]: !current[key] }))} />}</></>}{false && activeTab === 'players' ? <section className="grid gap-5 md:grid-cols-[1fr_340px]"><div className="rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-5"><h2 className="mb-4 text-lg font-bold">Equipos <span className="text-sm font-normal text-emerald-200">{players.length} equipos</span></h2><div className="grid gap-3 sm:grid-cols-2">{players.map((player) => <div key={player.id} className="flex items-center justify-between rounded-xl border border-[color:var(--pt-accent)]/50 p-3"><div className="flex items-center gap-3"><span className={`grid size-10 place-items-center rounded-full text-xs font-black text-white ${player.color}`}>{player.initials}</span><span className="font-semibold">{player.name}</span></div><button onClick={() => setPlayers(players.filter((p) => p.id !== player.id))} className="text-slate-300 hover:text-red-500"><Trash2 className="size-4" /></button></div>)}</div></div><form onSubmit={addPlayer} className="rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-5"><h2 className="mb-1 font-bold">Sumar equipo</h2><p className="mb-4 text-sm text-emerald-100">Agregá todos los equipos que quieras.</p><input value={playerName} onChange={(e) => setPlayerName(e.target.value)} placeholder="Nombre del equipo" className="mb-3 w-full rounded-lg border border-slate-200 p-2.5 text-sm" /><Button type="submit" className="w-full">Sumar equipo</Button></form></section> : <><UpcomingMatches players={players} matches={leagueMatches} getPlayer={getPlayer} onAddUpcoming={openUpcomingForm} onRemoveUpcoming={removeMatch} canEdit={canEdit} /><div className={['Europa League', 'Sudamericana'].includes(activeTournament) ? 'hidden' : 'grid gap-6 lg:grid-cols-[1.35fr_1fr]'}><section className="rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]"><div className="flex items-center justify-between border-b border-[color:var(--pt-accent)]/50 px-5 py-4"><div><h2 className="font-bold">Tabla de posiciones</h2><p className="text-xs text-emerald-100">Ordenada por puntos y diferencia de gol</p></div><button className="text-emerald-200"><MoreHorizontal /></button></div><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-emerald-200"><tr><th className="px-5 py-3">Pos</th><th className="px-2 py-3">Equipo</th><th className="px-2 py-3 text-center">PJ</th><th className="px-2 py-3 text-center">DG</th><th className="px-5 py-3 text-center">Pts</th></tr></thead><tbody>{table.map((team, index) => <tr key={team.id} className="border-t border-[color:var(--pt-accent)]/50"><td className="px-5 py-3 font-bold text-emerald-200">{String(index + 1).padStart(2, '0')}</td><td className="px-2 py-3"><div className="flex items-center gap-2.5"><span className={`grid size-8 place-items-center rounded-lg text-[10px] font-black text-white ${team.color}`}>{team.initials}</span><span className="whitespace-nowrap font-semibold">{team.name}</span></div></td><td className="px-2 py-3 text-center text-emerald-100">{team.played}</td><td className={`px-2 py-3 text-center font-semibold ${team.gd > 0 ? 'text-emerald-600' : team.gd < 0 ? 'text-red-500' : 'text-emerald-200'}`}>{team.gd > 0 ? '+' : ''}{team.gd}</td><td className="px-5 py-3 text-center text-base font-black">{team.points}</td></tr>)}</tbody></table></div></section><section className="rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]"><div className="flex items-center justify-between border-b border-[color:var(--pt-accent)]/50 px-5 py-4"><div><h2 className="manual-results-title font-bold">Últimos resultados</h2><p className="text-xs text-emerald-100">Cargados manualmente</p></div><button onClick={() => setActiveTab('matches')} className="text-xs font-bold text-[color:var(--pt-border)]">Ver todos</button></div><div className="flex flex-col">{matches.slice(0, 4).map((match) => <div key={match.id} className="flex items-center justify-between border-b border-[color:var(--pt-accent)]/50 px-5 py-4 last:border-0"><div><p className="text-xs text-emerald-200">{match.round} · {match.date}</p><div className="mt-2 flex items-center gap-2 text-sm font-semibold"><span>{getPlayer(match.home).name}</span><b className="rounded bg-[color:var(--pt-surface)] px-2 py-1">{match.homeGoals} - {match.awayGoals}</b><span>{getPlayer(match.away).name}</span></div></div><Trash2 className="size-4 text-slate-300" /></div>)}</div></section></div></>}
        {activeTab === 'players' && <div className="corner-style-surface"><TeamStatsPanel seasonLabel={SEASON_TOURNAMENTS.has(activeTournament) ? activeSeason.split('/').map((year) => year.slice(-2)).join('/') : undefined} knownPlayerNames={knownPlayerNames} teams={players} selectedTeamId={selectedTeamId} onSelectTeam={setSelectedTeamId} stats={playerStats[selectedTeamId] ?? []} newPlayer={newPlayer} setNewPlayer={setNewPlayer} onAdd={addPlayerStat} onUpdate={updatePlayerStat} onRemove={removePlayerStat} tournament={activeTournament} teamGroups={teamGroups} newTeamName={newTeamName} setNewTeamName={setNewTeamName} newTeamGroup={newTeamGroup} setNewTeamGroup={setNewTeamGroup} onAddTeam={addTeam} onRemoveTeam={removeTeam} /><DisciplinePanel teamName={getPlayer(selectedTeamId).name} players={playerStats[selectedTeamId] ?? []} statuses={discipline.current} unverified={discipline.unverified} teamId={selectedTeamId} canEdit={canEdit && persistenceLoaded} onBaseline={updateDisciplineBaseline} /></div>}{activeTab === 'matches' && <section className="corner-style-surface mt-6 rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]"><div className="border-b border-[color:var(--pt-accent)]/50 px-5 py-4"><h2 className="font-bold">Todos los partidos</h2><p className="text-xs text-emerald-100">Historial completo de la competencia</p></div>{leagueMatches.filter((match) => match.status === 'played').map((match) => <div key={match.id} className="flex items-center justify-between border-b border-[color:var(--pt-accent)]/50 px-5 py-4 last:border-0"><div className="flex items-center gap-3">{countryFlag(getPlayer(match.home).name)}<span className="text-sm font-semibold">{getPlayer(match.home).name}</span><strong className="rounded-lg bg-[color:var(--pt-surface)] px-3 py-1.5">{match.homeGoals} - {match.awayGoals}</strong><span className="text-sm font-semibold">{getPlayer(match.away).name}</span>{countryFlag(getPlayer(match.away).name)}</div><div className="flex items-center gap-3"><div className="hidden text-right text-xs text-emerald-200 sm:block"><span className="block">{highlightAbandonment(match.date)}</span><span className="block font-semibold">{match.round}</span></div><button type="button" onClick={() => removeMatch(match.id)} aria-label={`Eliminar resultado de ${getPlayer(match.home).name} y ${getPlayer(match.away).name}`} className="rounded-lg p-2 text-emerald-200 transition-colors hover:bg-red-500/15 hover:text-red-300"><Trash2 className="size-4" /></button></div></div>)}</section>}
        </>
        </>}
        </div>
        </div>
      </main>
      <footer className="w-full px-4 pb-7 pt-4 text-center text-sm text-emerald-100 sm:px-8 lg:px-10 xl:px-12"><div className="mx-auto mb-4 h-px w-full bg-emerald-100/80" /><p>La falopa es perjudicial, basta de parsec</p></footer>
    </div>
  )
}

function CopaAmericaGroups({ table, teamGroups, groupLabels, competition, season, seasonStats }: { table: ReturnType<typeof calculateTable>; teamGroups: Record<string, TournamentGroup>; groupLabels: TournamentGroup[]; competition: string; season?: Season; seasonStats?: Record<string, { played: number; won: number; drawn: number; points: number; gf: number; ga: number; gd: number }> }) {
  const showTeamHover = ['Champions League', 'Libertadores', 'Copa América', 'Eurocopa'].includes(competition) && Boolean(season && seasonStats)
  const normalizeName = (name: string) => normalizeTeamDisplayName(name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()
  const renderGroup = (name: string, teams: typeof table) => <section key={name} className="overflow-hidden rounded-xl border border-[color:var(--pt-accent)]/70 bg-[color:var(--pt-deep)]"><div className="border-b border-[color:var(--pt-accent)]/60 px-4 py-3"><h2 className="text-lg font-black">{name}</h2><p className="text-xs text-emerald-100">Clasificación del grupo</p></div><div className="w-full overflow-hidden"><table className="copa-group-table w-full table-fixed text-left text-xs sm:text-sm"><thead className="bg-[color:var(--pt-deep)] text-xs uppercase tracking-wider text-emerald-200"><tr><th className="w-10 px-2 py-2">#</th><th className="px-2 py-2">Equipos</th><th className="w-12 px-1 py-2 text-center">PTS</th><th className="w-12 px-1 py-2 text-center">PJ</th><th className="w-14 px-1 py-2 text-center">GOL</th><th className="w-12 px-1 py-2 text-center">+/-</th><th className="w-10 px-1 py-2 text-center">G</th><th className="w-10 px-1 py-2 text-center">E</th><th className="w-10 px-1 py-2 text-center">P</th></tr></thead><tbody>{teams.map((team, index) => <tr key={team.id} className={`border-t border-[color:var(--pt-accent)]/40 ${index % 2 === 0 ? 'bg-[color:var(--pt-panel)]' : 'bg-[color:var(--pt-panel-deep)]'}`}><td className="w-10 px-2 py-2"><span className={`inline-flex size-7 items-center justify-center rounded-full font-bold ${index < 2 ? 'bg-sky-500 text-white' : groupLabels.length === 4 && index === 2 ? 'bg-orange-500 text-white' : 'text-emerald-100'}`}>{index + 1}</span></td><td className="whitespace-nowrap px-2 py-2 font-bold"><span className="mr-1.5 inline-flex align-middle" aria-hidden="true">{countryFlag(team.name)}</span>{showTeamHover ? <TeamSeasonHoverCard name={team.name} season={season!} stats={seasonStats?.[normalizeName(team.name)] ?? { played: 0, won: 0, drawn: 0, points: 0, gf: 0, ga: 0, gd: 0 }} /> : team.name}</td><td className="w-12 px-1 py-2 text-center font-black"><span className={undefined}>{team.points}</span></td><td className="w-12 px-1 py-2 text-center"><span className={undefined}>{team.played}</span></td><td className="w-14 px-1 py-2 text-center"><span className={undefined}>{team.gf}:{team.ga}</span></td><td className={`w-12 px-1 py-2 text-center font-bold ${team.gd > 0 ? 'text-emerald-300' : team.gd < 0 ? 'text-red-300' : 'text-white'}`}><span className={undefined}>{team.gd > 0 ? `+${team.gd}` : team.gd}</span></td><td className="w-10 px-1 py-2 text-center"><span className={undefined}>{team.won}</span></td><td className="w-10 px-1 py-2 text-center"><span className={undefined}>{team.drawn}</span></td><td className="w-10 px-1 py-2 text-center"><span className={undefined}>{team.lost}</span></td></tr>)}</tbody></table></div><div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-[color:var(--pt-accent)]/50 bg-[color:var(--pt-head)] px-5 py-3 text-sm font-bold">{groupLabels.length === 4 ? <><span className="flex items-center gap-2"><span className="size-3 rounded-full bg-sky-400" />Cuartos de final</span><span className="flex items-center gap-2"><span className="size-3 rounded-full bg-orange-500" />{competition === 'Libertadores' ? 'Sudamericana' : 'Europa League'}</span></> : <span className="flex items-center gap-2"><span className="size-3 rounded-full bg-sky-400" />Semifinales</span>}</div></section>;
  return <section className={`grid gap-5 ${groupLabels.length === 4 ? 'sm:grid-cols-2' : ''}`}>{groupLabels.map((group) => renderGroup(`Grupo ${group}`, table.filter((team) => (teamGroups[team.id] ?? 'A') === group)))}</section>
}

function MatchdayCard({ matches, players, bracket, competition, season, disciplineScope, coachTeams, coachHistory, playerStats, suspensions, sharedSuspensions, unverified, canEdit, onCardChange }: { matches: Match[]; players: Player[]; bracket: CopaVisualBracket; competition: string; season: Season; disciplineScope: string; coachTeams: CoachTeams; coachHistory: ReturnType<typeof buildCoachHistory>; playerStats: Record<string, PlayerStat[]>; suspensions: Record<number, Array<{ teamId: string; playerId: string; name: string; competition?: string }>>; sharedSuspensions: Array<{ teamId: string; playerId: string; name: string; competition?: string; matchId: number }>; unverified: Record<string, boolean>; canEdit: boolean; onCardChange: (matchId: number, teamId: string, playerId: string, field: 'yellow' | 'red' | 'injuries', value: number) => void }) {
  const { data: youtubeData } = useSWR<{ videos: { title: string; description?: string; url: string }[] }>('/api/youtube-videos', (url: string) => fetch(url).then((response) => response.json()), { refreshInterval: 300000 })
  const youtubeVideos = youtubeData?.videos ?? []
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
  const getAutomaticVideo = (match: Match | BracketMatch, roundLabel: string, leg?: 1 | 2) => {
    const home = normalize(getName(match.home))
    const away = normalize(getName(match.away))
    if (!home || !away || home === 'a decidirse' || away === 'a decidirse') return undefined
    const roundNumber = roundLabel.match(/\d+/)?.[0]
    return youtubeVideos.find((video) => {
      const searchableText = normalize(`${video.title} ${video.description ?? ''}`)
      const teamsMatch = searchableText.includes(home) && searchableText.includes(away)
      const roundAliases = roundLabel === 'Semifinales' ? ['semifinal', 'semifinales'] : roundLabel === 'Cuartos' ? ['cuarto', 'cuartos'] : roundLabel === 'Octavos' ? ['octavo', 'octavos'] : [normalize(roundLabel)]
      const competitionAliases = competition === 'Copa América' ? ['copa america', 'copaamerica'] : competition === 'La Liga' ? ['laliga', 'la liga'] : [normalize(competition)]
      const competitionMatch = competitionAliases.some((alias) => searchableText.includes(alias))
      const roundMatch = !roundNumber || searchableText.includes(`fecha ${roundNumber}`) || roundAliases.some((alias) => searchableText.includes(alias))
      const legAliases = leg === 1 ? ['ida', 'primer partido', 'first leg', 'l1'] : leg === 2 ? ['vuelta', 'segundo partido', 'second leg', 'l2'] : []
      const legMatch = !leg || legAliases.some((alias) => searchableText.includes(alias))
      return teamsMatch && competitionMatch && roundMatch && legMatch
    })?.url
  }
  const leagueTournaments = ['Premier League', 'La Liga', 'Serie A', 'SuperLiga', 'Brasileirao', 'Liga Profesional Argentina']
  const hasElimination = !leagueTournaments.includes(competition)
  const matchesForScoreboard = matches.filter((match) => ['played', 'upcoming'].includes(match.status ?? '')).filter((match) => !leagueTournaments.includes(competition) || !['Semis', 'Final', 'Semifinal', 'Semifinales', 'Semifinal 1', 'Semifinal 2'].includes(match.round))
  const dateRounds = Array.from(new Set(matchesForScoreboard.map((match) => match.round))).sort((a, b) => {
    const dateA = Number(a.match(/\d+/)?.[0] ?? 0)
    const dateB = Number(b.match(/\d+/)?.[0] ?? 0)
    return dateA - dateB || a.localeCompare(b)
  })
  const knockoutRounds = hasElimination ? [
    { key: 'round16' as const, label: 'Octavos', matches: bracket.round16 },
    { key: 'quarterfinals' as const, label: 'Cuartos', matches: bracket.quarterfinals },
    { key: 'semifinals' as const, label: 'Semifinales', matches: bracket.semifinals },
    { key: 'final' as const, label: 'Final', matches: [bracket.final] },
  ].filter((round) => round.matches.some((match) => match.home || match.away)) : []
  const rounds = [...dateRounds.map((label) => ({ label, matches: matchesForScoreboard.filter((match) => match.round === label) })), ...knockoutRounds]
  const [roundIndex, setRoundIndex] = useState(0)
  const [expandedMatchId, setExpandedMatchId] = useState<string | number | null>(null)
  const currentRound = rounds[roundIndex] ?? { label: 'Sin fechas', matches: [] }
  const roundMatches = currentRound.matches
  const bracketRound = 'key' in currentRound ? currentRound.key : undefined
  const bracketRoundIndex = bracketRound ? BRACKET_ROUNDS.findIndex(({ key }) => key === bracketRound) : -1
  const hasTwoLegCards = TWO_LEG_TOURNAMENTS.has(competition) && ['Cuartos', 'Semifinales'].includes(currentRound.label)
  const displayMatches: Array<Match | (BracketMatch & { leg?: 1 | 2; bracketDisciplineId?: number })> = hasTwoLegCards ? roundMatches.flatMap((match, index): Array<Match | (BracketMatch & { leg?: 1 | 2; bracketDisciplineId?: number })> => {
    if ('id' in match || !bracketRound) return [match]
    const firstId = bracketDisciplineId(disciplineScope, bracketRoundIndex, index)
    return [
      { ...match, homeGoals: match.homeGoals || '?', awayGoals: match.awayGoals || '?', date: match.firstLegDate ?? match.date, leg: 1 as const, bracketDisciplineId: firstId, cards: match.cards ?? [] },
      { ...match, home: match.away, away: match.home, homeGoals: match.secondLegHomeGoals || '?', awayGoals: match.secondLegAwayGoals || '?', date: match.secondLegDate, leg: 2 as const, bracketDisciplineId: firstId + 1, cards: match.secondLegCards ?? [] },
    ]
  }) : roundMatches.map((match, index) => 'id' in match || !bracketRound ? match : ({ ...match, bracketDisciplineId: bracketDisciplineId(disciplineScope, bracketRoundIndex, index), cards: match.cards ?? [] }))
  const getName = (id: string) => players.find((player) => player.id === id)?.name ?? players.find((player) => normalizeDisciplineIdentity(player.name) === id)?.name ?? 'A decidirse'
  const teamIdentities = new Set(players.map((player) => normalizeDisciplineIdentity(player.name)))
  const crossTournamentSuspensions = sharedSuspensions.filter((player) => player.competition && player.competition !== competition && teamIdentities.has(player.teamId))
  const isLeagueCompetition = ['Premier League', 'La Liga', 'Serie A', 'SuperLiga', 'Brasileirao', 'Liga Profesional Argentina', 'Liga Sudamericana'].includes(competition)
  const getFlag = (id: string) => id && players.some((player) => player.id === id) ? countryFlag(getName(id)) : <span className="inline-flex size-6 items-center justify-center rounded-full border border-emerald-300/60 text-xs font-black text-emerald-100">?</span>
  const getVideoEmbed = (url?: string) => {
    if (!url) return null
    try {
      const parsed = new URL(url)
      if (parsed.hostname.includes('youtu.be')) return `https://www.youtube.com/embed/${parsed.pathname.slice(1)}`
      if (parsed.hostname.includes('youtube.com')) return `https://www.youtube.com/embed/${parsed.searchParams.get('v') ?? parsed.pathname.split('/').pop()}`
      return url
    } catch { return null }
  }

  return <section className="matchday-card rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-2.5 sm:p-3 lg:p-2.5">
    <div className="mb-2 flex items-center justify-between border-b border-[color:var(--pt-accent)]/50 pb-2 lg:mb-2 lg:pb-2">
      <button type="button" aria-label="Fecha anterior" disabled={roundIndex === 0} onClick={() => setRoundIndex((index) => Math.max(0, index - 1))} className="rounded-full p-2 text-emerald-100 transition hover:bg-[color:var(--pt-border)] disabled:cursor-not-allowed disabled:opacity-30"><ChevronLeft className="size-6" /></button>
      <div className="text-center"><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-200">Partidos</p><h2 className="text-2xl font-black">{highlightAbandonment(currentRound.label)}</h2></div>
      <button type="button" aria-label="Siguiente fecha o ronda" disabled={roundIndex === rounds.length - 1 || rounds.length === 0} onClick={() => setRoundIndex((index) => Math.min(rounds.length - 1, index + 1))} className="rounded-full p-2 text-emerald-100 transition hover:bg-[color:var(--pt-border)] disabled:cursor-not-allowed disabled:opacity-30"><ChevronRight className="size-6" /></button>
    </div>
    {!isLeagueCompetition && crossTournamentSuspensions.length > 0 && <aside aria-label="Sanciones pendientes en otros torneos" className="mb-3 rounded-lg border border-amber-300/60 bg-[color:var(--pt-deep)] px-3 py-2 text-sm"><p className="font-bold text-amber-200">Sanción compartida pendiente</p>{crossTournamentSuspensions.map((player) => <p key={`${player.teamId}-${player.playerId}-${player.matchId}`} className="text-emerald-100">{player.name} · {getName(player.teamId)} · la cumplirá en {player.competition}</p>)}</aside>}
<div className="space-y-2">
      {roundMatches.length === 0 && <p className="py-8 text-center text-sm text-emerald-100">Todavía no hay resultados cargados.</p>}
      {displayMatches.map((match, matchIndex) => {
        const leg = 'leg' in match ? match.leg : undefined
        const legLabel = leg === 1 ? 'Ida' : leg === 2 ? 'Vuelta' : undefined
        const matchId = 'id' in match ? match.id : `${currentRound.label}-${matchIndex}`
        const disciplineMatchId = 'id' in match ? match.id : match.bracketDisciplineId
        const isExpanded = expandedMatchId === matchId
        const isUpcoming = 'id' in match ? match.status === 'upcoming' : !match.homeGoals || !match.awayGoals || match.homeGoals === '?' || match.awayGoals === '?'
        const savedVideoUrl = 'videoUrl' in match ? match.videoUrl : undefined
        const embedUrl = 'status' in match && match.status === 'upcoming' ? null : getVideoEmbed(savedVideoUrl ?? getAutomaticVideo(match, currentRound.label, leg))
        return <article key={matchId} className="overflow-hidden rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-deep)]">
          {legLabel && <p className="border-b border-[color:var(--pt-accent)]/50 px-3 py-1 text-center text-[10px] font-bold uppercase tracking-wide text-sky-200">Partido de {legLabel.toLowerCase()}</p>}
          <div className="flex items-center justify-between gap-2 p-3 lg:p-2">
            <div className="min-w-0 flex-1 text-right"><div className="flex items-center justify-end gap-1.5 text-sm font-bold lg:text-xs"><span className="truncate">{getName(match.home)}</span><span className="shrink-0">{getFlag(match.home)}</span></div></div>
            <strong className="shrink-0 rounded-md border-2 border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-2.5 py-1.5 text-base font-black lg:px-2 lg:py-1 lg:text-sm">{'status' in match && match.status === 'upcoming' ? '?' : `${match.homeGoals} - ${match.awayGoals}`}</strong>
            <div className="min-w-0 flex-1"><div className="flex items-center gap-1.5 text-sm font-bold lg:text-xs"><span>{getFlag(match.away)}</span><span className="truncate">{getName(match.away)}</span></div></div>
          </div>
          {isUpcoming && disciplineMatchId != null && (suspensions[disciplineMatchId]?.length ?? 0) > 0 && <div className="border-t border-[color:var(--pt-accent)]/50 px-3 py-2 text-sm"><p className="font-bold text-emerald-200">No juegan este partido</p>{suspensions[disciplineMatchId].map((player) => <p key={`${player.teamId}-${player.playerId}`} className="text-emerald-100">{player.name} · {getName(player.teamId)}</p>)}</div>}
          {isUpcoming && isLeagueCompetition && crossTournamentSuspensions.some((player) => [match.home, match.away].some((teamId) => normalize(getName(teamId)) === player.teamId)) && <div className="border-t border-[color:var(--pt-accent)]/50 px-3 py-2 text-sm"><p className="font-bold text-emerald-200">No juegan este partido</p>{crossTournamentSuspensions.filter((player) => [match.home, match.away].some((teamId) => normalize(getName(teamId)) === player.teamId)).map((player) => <p key={`${player.teamId}-${player.playerId}-${player.matchId}`} className="text-emerald-100">{player.name} · {getName(player.teamId)}</p>)}</div>}
          {isUpcoming && [match.home, match.away].some((teamId) => (playerStats[teamId] ?? []).some((player) => unverified[`${teamId}\u0000${player.id}`])) && <p className="border-t border-[color:var(--pt-accent)]/50 px-3 py-2 text-xs text-emerald-100">Hay tarjetas anteriores sin verificar. Revisá el control de tarjetas de ambos equipos.</p>}
          {isUpcoming && <MatchProbability home={players.find((player) => player.id === match.home)?.name} away={players.find((player) => player.id === match.away)?.name} season={season} competition={competition} coachTeams={coachTeams} history={coachHistory} />}
          <button type="button" onClick={() => setExpandedMatchId(isExpanded ? null : matchId)} aria-expanded={isExpanded} className="flex w-full items-center justify-center gap-2 border-t border-[color:var(--pt-accent)]/50 px-3 py-1.5 text-[11px] lg:py-1 font-bold uppercase tracking-wider text-emerald-200 transition hover:bg-[color:var(--pt-border)]/40"><span>{isExpanded ? 'Ocultar detalles' : 'Ver más'}</span><ChevronDown className={`size-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} /></button>
          {isExpanded && <div className="space-y-2 border-t border-[color:var(--pt-accent)]/50 p-2"><p className="text-xs text-emerald-200">{'date' in match && match.date ? highlightAbandonment(match.date) : <>Ronda: {highlightAbandonment(`${currentRound.label}${legLabel ? ` · ${legLabel}` : ''}`)}</>}</p>{!isUpcoming && disciplineMatchId != null && <MatchDiscipline home={players.find((player) => player.id === match.home)} away={players.find((player) => player.id === match.away)} playerStats={playerStats} cards={match.cards ?? []} canEdit={canEdit} onChange={(teamId, playerId, field, value) => onCardChange(disciplineMatchId, teamId, playerId, field, value)} />}{embedUrl ? <div className="aspect-video overflow-hidden rounded-lg bg-black"><iframe src={embedUrl} title={`Video de ${getName(match.home)} contra ${getName(match.away)}`} className="size-full" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /></div> : <div className="flex items-center justify-center gap-2 rounded-lg border border-dashed border-[color:var(--pt-accent)] p-5 text-sm text-emerald-100"><Play className="size-4" />No hay video asociado a este partido.</div>}</div>}
        </article>
      })}
    </div>
  </section>
}

function StandingsTable({ table, competition, season, copaChampionId, seasonStats }: { table: ReturnType<typeof calculateTable>; competition: string; season: Season; copaChampionId?: string; seasonStats: Record<string, { played: number; won: number; drawn: number; points: number; gf: number; ga: number; gd: number }> }) {
  const qualificationLeagues = ['Premier League', 'La Liga', 'Serie A', 'Brasileirao', 'Liga Profesional Argentina']
  const isLaLiga = competition === 'La Liga'
  const laLigaSlots = isLaLiga ? getLaLigaQualificationSlots(table, copaChampionId) : undefined
  const showQualifications = isLaLiga || (season === '2024/2025' && qualificationLeagues.includes(competition))
  const showLegacyPremierLeagueRules = season === '2026/2027' && competition === 'Premier League'
  const isSouthAmericanLeague = competition === 'Liga Sudamericana'
  const showQualificationLegend = showQualifications || showLegacyPremierLeagueRules || isSouthAmericanLeague
  const positionClass = (index: number) => {
  if (!showQualificationLegend) return 'text-emerald-200'
  if (isLaLiga) {
    const teamId = table[index].id
    if (teamId === laLigaSlots?.relegated) return 'bg-red-600 text-white'
    if (laLigaSlots?.championsLeague.includes(teamId)) return 'bg-sky-500 text-white'
    if (laLigaSlots?.europaLeague.includes(teamId)) return 'bg-orange-500 text-white'
    return 'text-emerald-200'
  }
  if (isSouthAmericanLeague) {
      if (index < 4) return 'bg-sky-500 text-white'
      if (index < 6) return 'bg-orange-500 text-white'
      return 'text-emerald-200'
    }
    if (competition === 'Premier League') {
      if (season === '2024/2025') {
        if (index < 3) return 'bg-sky-500 text-white'
        if (index < 5) return 'bg-orange-500 text-white'
        if (index === getRelegationIndex(competition, season, table.length)) return 'bg-red-600 text-white'
      } else {
        if (index < 4) return 'bg-sky-500 text-white'
        if (index < 6) return 'bg-orange-500 text-white'
        if (index === getRelegationIndex(competition, season, table.length)) return 'bg-red-600 text-white'
      }
    } else {
      if (index < 4) return 'bg-sky-500 text-white'
      if (index === 4) return 'bg-orange-500 text-white'
      if (index === getRelegationIndex(competition, season, table.length)) return 'bg-red-600 text-white'
    }
    return 'text-emerald-200'
  }
  return <section className="standings-table relative z-10 mb-6 overflow-visible rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]"><div className="border-b border-[color:var(--pt-accent)]/50 px-5 py-4"><h2 className="font-bold">Tabla de posiciones</h2>{!isLaLiga && <p className="text-xs text-emerald-100">Rendimiento acumulado por equipo</p>}</div><div className="w-full overflow-visible"><table className="w-full table-fixed text-left text-xs sm:text-sm"><thead className="bg-[color:var(--pt-deep)] text-xs uppercase tracking-wider text-emerald-200"><tr><th className="w-10 px-2 py-2">#</th><th className="px-2 py-2">Equipos</th><th className="w-12 px-1 py-2 text-center">PTS</th><th className="w-12 px-1 py-2 text-center">PJ</th><th className="w-14 px-1 py-2 text-center">GOL</th><th className="w-12 px-1 py-2 text-center">+/-</th><th className="w-10 px-1 py-2 text-center">G</th><th className="w-10 px-1 py-2 text-center">E</th><th className="w-10 px-1 py-2 text-center">P</th></tr></thead><tbody>{table.map((team, index) => <tr key={team.id} className={`border-t border-[color:var(--pt-accent)]/40 ${index % 2 === 0 ? 'bg-[color:var(--pt-panel)]' : 'bg-[color:var(--pt-panel-deep)]'}`}><td className="w-10 px-2 py-2 font-bold"><span className={`inline-flex size-7 items-center justify-center rounded-full ${positionClass(index)}`}>{index + 1}{isLaLiga && <span className="sr-only">{laLigaSlots?.championsLeague.includes(team.id) ? ', clasifica a Champions League' : laLigaSlots?.europaLeague.includes(team.id) ? ', clasifica a Europa League' : team.id === laLigaSlots?.relegated ? ', descenso' : ''}</span>}{isSouthAmericanLeague && index < 6 && <span className="sr-only">{index < 4 ? ', clasifica a Libertadores' : ', clasifica a Sudamericana'}</span>}</span></td><td className="whitespace-nowrap px-2 py-2 font-bold"><span className="mr-1.5 inline-flex align-middle" aria-hidden="true">{countryFlag(team.name)}</span><TeamSeasonHoverCard name={team.name} season={season} stats={seasonStats[normalizeTeamDisplayName(team.name).normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase()] ?? team} /></td><td className="w-14 px-1 py-2 text-center font-black"><span className={undefined}>{team.points}</span></td><td className="w-14 px-1 py-2 text-center"><span className={undefined}>{team.played}</span></td><td className="w-14 px-1 py-2 text-center"><span className={undefined}>{team.gf}:{team.ga}</span></td><td className={`w-12 px-1 py-2 text-center font-bold ${team.gd > 0 ? 'text-emerald-300' : team.gd < 0 ? 'text-red-300' : 'text-white'}`}><span className={undefined}>{team.gd > 0 ? `+${team.gd}` : team.gd}</span></td><td className="w-10 px-1 py-2 text-center"><span className={undefined}>{team.won}</span></td><td className="w-10 px-1 py-2 text-center"><span className={undefined}>{team.drawn}</span></td><td className="w-10 px-1 py-2 text-center"><span className={undefined}>{team.lost}</span></td></tr>)}</tbody></table></div>{showQualificationLegend && <ul aria-label="Referencias de clasificación" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[color:var(--pt-accent)]/50 bg-[color:var(--pt-head)] px-5 py-3 text-sm font-bold text-emerald-100"><li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-sky-500" />{isSouthAmericanLeague ? 'Libertadores' : 'UEFA Champions League'}</li><li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-orange-500" />{isSouthAmericanLeague ? 'Sudamericana' : 'Europa League'}</li>{!isSouthAmericanLeague && <li className="flex items-center gap-2"><span aria-hidden="true" className="size-3 rounded-full bg-red-600" />Descenso</li>}</ul>}</section>
}

function CopaAmericaBracket({ players, bracket, onChange }: { players: Player[]; bracket: CopaBracket; onChange: React.Dispatch<React.SetStateAction<CopaBracket>> }) {
  const update = (match: keyof CopaBracket, field: keyof BracketMatch, value: string) => onChange((current) => ({ ...current, [match]: { ...current[match], [field]: value } }))
  const matchCard = (title: string, key: keyof CopaBracket) => { const match = bracket[key]; return <div className="rounded-xl border border-[color:var(--pt-accent)]/60 bg-[color:var(--pt-surface)] p-4"><h3 className="mb-3 font-bold">{title}</h3><div className="grid gap-2 sm:grid-cols-[1fr_70px_70px_1fr]"><select aria-label={`${title} equipo local`} value={match.home} onChange={(e) => update(key, 'home', e.target.value)} className="rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-2 text-sm text-white"><option value="">Elegir equipo</option>{players.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select><input aria-label={`${title} goles local`} type="number" min="0" value={match.homeGoals} onChange={(e) => update(key, 'homeGoals', e.target.value)} placeholder="0" className="rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-2 text-center text-white" /><input aria-label={`${title} goles visitante`} type="number" min="0" value={match.awayGoals} onChange={(e) => update(key, 'awayGoals', e.target.value)} placeholder="0" className="rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-2 text-center text-white" /><select aria-label={`${title} equipo visitante`} value={match.away} onChange={(e) => update(key, 'away', e.target.value)} className="rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-2 text-sm text-white"><option value="">Elegir equipo</option>{players.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}</select></div></div> }
  return <section className="bracket-card mt-6 rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-5"><div className="mb-4"><h2 className="text-lg font-bold">Cuadro de eliminación</h2><p className="text-xs text-emerald-100">Completá los equipos y resultados de semifinales y final.</p></div><div className="grid gap-5 lg:grid-cols-3"><div><p className="mb-2 text-sm font-bold text-emerald-200">Semifinales</p><div className="space-y-3">{matchCard('Semifinal 1', 'semifinal1')}{matchCard('Semifinal 2', 'semifinal2')}</div></div><div className="lg:col-span-2"><p className="mb-2 text-sm font-bold text-emerald-200">Final</p>{matchCard('Final', 'final')}</div></div></section>
}

function CopaAmericaBracketVisual({ players, bracket, onChange, champion, onChampionChange, competition = 'Copa América' }: { players: Player[]; bracket: CopaVisualBracket; onChange: React.Dispatch<React.SetStateAction<CopaVisualBracket>>; champion: string; onChampionChange: (value: string) => void; competition?: string }) {
  const update = (round: keyof CopaVisualBracket, index: number | null, field: keyof BracketMatch, value: string) => onChange((current) => { const source = current[round]; if (Array.isArray(source)) { const matches = [...source]; while (matches.length < (round === 'quarterfinals' ? 4 : 2)) matches.push({ home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' }); return { ...current, [round]: matches.map((match, matchIndex) => matchIndex === index ? { ...match, [field]: value } : match) } } return { ...current, [round]: { ...source, [field]: value } } })
  
  const matchCard = (round: keyof CopaVisualBracket, index: number | null, label: string) => {
    const source = bracket[round]
    const match = (Array.isArray(source) ? source[index ?? 0] : source) ?? { home: '', away: '', homeGoals: '', awayGoals: '', homePenalties: '', awayPenalties: '' }
    const isTwoLegMatch = ['Champions League', 'Europa League', 'UEFA Champions League', 'Libertadores', 'Sudamericana'].includes(competition) && round !== 'final'
    const homeGoals = Number(match.homeGoals) + (isTwoLegMatch ? Number(match.secondLegAwayGoals || 0) : 0)
    const awayGoals = Number(match.awayGoals) + (isTwoLegMatch ? Number(match.secondLegHomeGoals || 0) : 0)
    const homePenalties = Number(match.homePenalties)
    const awayPenalties = Number(match.awayPenalties)
    const hasCompleteTie = !isTwoLegMatch || (match.secondLegHomeGoals !== '' && match.secondLegHomeGoals != null && match.secondLegAwayGoals !== '' && match.secondLegAwayGoals != null)
    const winnerId = hasCompleteTie && (homeGoals > awayGoals || (homeGoals === awayGoals && homePenalties > awayPenalties)) ? match.home : hasCompleteTie && (awayGoals > homeGoals || (awayGoals === homeGoals && awayPenalties > homePenalties)) ? match.away : ''
    const homeTeam = players.find(p => p.id === match.home)
    const awayTeam = players.find(p => p.id === match.away)
    const homeName = homeTeam?.name ?? 'A decidirse'
    const awayName = awayTeam?.name ?? 'A decidirse'
    const placeholderFlag = <span className="mr-2 inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-emerald-300/60 text-xs font-black text-emerald-100">?</span>
    
    return (
      <div className="rounded-lg border border-[color:var(--pt-accent)]/70 bg-[color:var(--pt-pitch)] p-0">
        <div className="mb-1 bg-[color:var(--pt-deep-alt)] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-emerald-200">{label}</div>
        {isTwoLegMatch ? <div className="space-y-2 p-2">
          <div className="grid grid-cols-[minmax(0,1fr)_32px_32px] items-center gap-1 text-center text-[10px] font-black uppercase tracking-wide text-sky-200"><span /><span>L1</span><span>L2</span></div>
          <div className="flex items-center gap-1.5">
            {homeTeam ? countryFlag(homeTeam.name) : placeholderFlag}
            <select aria-label={`${label} equipo local`} value={match.home} onChange={(event) => update(round, index, 'home', event.target.value)} className={`min-w-0 flex-1 rounded bg-transparent text-xs outline-none ${winnerId === match.home && match.home ? 'font-bold text-yellow-300' : 'font-semibold text-white'}`}><option value="" className="bg-[color:var(--pt-surface-hover)]">{homeName}</option>{players.map((player) => <option key={player.id} value={player.id} className="bg-[color:var(--pt-surface-hover)]">{player.name}</option>)}</select>
            <input aria-label={`${label} L1 goles ${homeName}`} type="number" min="0" value={match.homeGoals} onChange={(event) => update(round, index, 'homeGoals', event.target.value)} placeholder="-" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-xs font-black text-amber-300 outline-none" />
            <input aria-label={`${label} L2 goles ${homeName}`} type="number" min="0" value={match.secondLegAwayGoals ?? ''} onChange={(event) => update(round, index, 'secondLegAwayGoals', event.target.value)} placeholder="-" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-xs font-black text-amber-300 outline-none" />
          </div>
          <div className="flex items-center gap-1.5">
            {awayTeam ? countryFlag(awayTeam.name) : placeholderFlag}
            <select aria-label={`${label} equipo visitante`} value={match.away} onChange={(event) => update(round, index, 'away', event.target.value)} className={`min-w-0 flex-1 rounded bg-transparent text-xs outline-none ${winnerId === match.away && match.away ? 'font-bold text-yellow-300' : 'font-semibold text-emerald-100'}`}><option value="" className="bg-[color:var(--pt-surface-hover)]">{awayName}</option>{players.map((player) => <option key={player.id} value={player.id} className="bg-[color:var(--pt-surface-hover)]">{player.name}</option>)}</select>
            <input aria-label={`${label} L1 goles ${awayName}`} type="number" min="0" value={match.awayGoals} onChange={(event) => update(round, index, 'awayGoals', event.target.value)} placeholder="-" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-xs font-black text-amber-300 outline-none" />
            <input aria-label={`${label} L2 goles ${awayName}`} type="number" min="0" value={match.secondLegHomeGoals ?? ''} onChange={(event) => update(round, index, 'secondLegHomeGoals', event.target.value)} placeholder="-" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-xs font-black text-amber-300 outline-none" />
          </div>
          <div className="space-y-1 border-t border-[color:var(--pt-accent)]/40 pt-2">
            <div className="flex flex-col gap-2"><p className="text-[10px] font-bold uppercase tracking-wide text-sky-200">Global</p>{isTwoLegMatch ? <div className="grid grid-cols-2 gap-2"><label className="min-w-0 text-[10px] font-medium text-emerald-200">Fecha L1<input aria-label={`${label} fecha L1`} type="date" value={match.firstLegDate ?? match.date ?? ''} onChange={(event) => update(round, index, 'firstLegDate', event.target.value)} className="mt-1 block w-full min-w-0 rounded bg-[color:var(--pt-deep-alt)] px-1.5 py-1 text-[10px] text-white outline-none" /></label><label className="min-w-0 text-[10px] font-medium text-emerald-200">Fecha L2<input aria-label={`${label} fecha L2`} type="date" value={match.secondLegDate ?? ''} onChange={(event) => update(round, index, 'secondLegDate', event.target.value)} className="mt-1 block w-full min-w-0 rounded bg-[color:var(--pt-deep-alt)] px-1.5 py-1 text-[10px] text-white outline-none" /></label></div> : <label className="flex items-center gap-2 text-[10px] font-medium text-emerald-200">Fecha<input aria-label={`${label} fecha`} type="date" value={match.date ?? ''} onChange={(event) => update(round, index, 'date', event.target.value)} className="min-w-0 rounded bg-[color:var(--pt-deep-alt)] px-1.5 py-0.5 text-[10px] text-white outline-none" /></label>}</div>
            <div className="grid grid-cols-[minmax(0,1fr)_32px_32px_10px_32px_32px_minmax(0,1fr)] items-center gap-1 text-[10px]">
              <span className="truncate font-semibold text-emerald-100">{homeName}</span><span className="rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center font-black text-amber-300">{hasCompleteTie ? homeGoals : '—'}</span><input aria-label={`${label} global penales ${homeName}`} type="number" min="0" value={match.homePenalties ?? ''} onChange={(event) => update(round, index, 'homePenalties', event.target.value)} placeholder="P" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-[10px] font-bold text-sky-200 outline-none" /><span className="text-center text-emerald-200">-</span><input aria-label={`${label} global penales ${awayName}`} type="number" min="0" value={match.awayPenalties ?? ''} onChange={(event) => update(round, index, 'awayPenalties', event.target.value)} placeholder="P" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-[10px] font-bold text-sky-200 outline-none" /><span className="rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center font-black text-amber-300">{hasCompleteTie ? awayGoals : '—'}</span><span className="truncate text-right font-semibold text-emerald-100">{awayName}</span>
            </div>
          </div>
        </div> : <div className="space-y-1 p-2">
          <div className="flex items-center gap-1.5">
            {homeTeam ? countryFlag(homeTeam.name) : placeholderFlag}
            <select aria-label={`${label} equipo local`} value={match.home} onChange={(event) => update(round, index, 'home', event.target.value)} className={`min-w-0 flex-1 rounded bg-transparent text-xs outline-none ${winnerId === match.home && match.home ? 'font-bold text-yellow-300' : 'font-semibold text-white'}`}><option value="" className="bg-[color:var(--pt-surface-hover)]">{homeName}</option>{players.map((player) => <option key={player.id} value={player.id} className="bg-[color:var(--pt-surface-hover)]">{player.name}</option>)}</select>
            <input aria-label={`${label} goles local`} type="number" min="0" value={match.homeGoals} onChange={(event) => update(round, index, 'homeGoals', event.target.value)} placeholder="-" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-xs font-black text-amber-300 outline-none" />
            <input aria-label={`${label} penales local`} type="number" min="0" value={match.homePenalties} onChange={(event) => update(round, index, 'homePenalties', event.target.value)} placeholder="P" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-[10px] font-bold text-sky-200 outline-none" />
          </div>
          <div className="flex items-center gap-1.5">
            {awayTeam ? countryFlag(awayTeam.name) : placeholderFlag}
            <select aria-label={`${label} equipo visitante`} value={match.away} onChange={(event) => update(round, index, 'away', event.target.value)} className={`min-w-0 flex-1 rounded bg-transparent text-xs outline-none ${winnerId === match.away && match.away ? 'font-bold text-yellow-300' : 'font-semibold text-emerald-100'}`}><option value="" className="bg-[color:var(--pt-surface-hover)]">{awayName}</option>{players.map((player) => <option key={player.id} value={player.id} className="bg-[color:var(--pt-surface-hover)]">{player.name}</option>)}</select>
            <input aria-label={`${label} goles visitante`} type="number" min="0" value={match.awayGoals} onChange={(event) => update(round, index, 'awayGoals', event.target.value)} placeholder="-" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-xs font-black text-amber-300 outline-none" />
            <input aria-label={`${label} penales visitante`} type="number" min="0" value={match.awayPenalties} onChange={(event) => update(round, index, 'awayPenalties', event.target.value)} placeholder="P" className="w-8 rounded bg-[color:var(--pt-deep-alt)] px-1 py-0.5 text-center text-[10px] font-bold text-sky-200 outline-none" />
          </div>
          <label className="flex items-center gap-2 px-2 pb-1 text-[10px] font-medium text-emerald-200">Fecha<input aria-label={`${label} fecha`} type="date" value={match.date ?? ''} onChange={(event) => update(round, index, 'date', event.target.value)} className="ml-auto min-w-0 rounded bg-[color:var(--pt-deep-alt)] px-1.5 py-0.5 text-[10px] text-white outline-none" /></label>
        </div>}
      </div>
    )
  }
  
  const hasRound16 = ['Mundial de Clubes', 'Mundial'].includes(competition)
  const isEuropaLeague = ['Europa League', 'Sudamericana'].includes(competition)
  const hasQuarterfinals = hasRound16 || ['Champions League', 'Europa League', 'UEFA Champions League', 'FA Cup', 'Copa Argentina', 'Copa del Rey', 'Coppa Italia', 'Copa SuperLiga', 'Copa do Brasil', 'Copa Sudamericana', 'Libertadores', 'Sudamericana'].includes(competition)
  const isSingleFinal = SINGLE_FINAL_TOURNAMENTS.has(competition)
  const column = (title: string, round: 'round16' | 'quarterfinals' | 'semifinals' | 'final', labels: string[]) => (
    <div className={`flex min-w-[200px] flex-1 flex-col ${round === 'quarterfinals' ? 'justify-center gap-3' : round === 'semifinals' ? 'justify-center gap-4' : 'justify-center'}`}>
      <h3 className="text-center text-base font-black uppercase text-white">{title}</h3>
      {labels.map((label, index) => <div key={label}>{matchCard(round, round === 'final' ? null : index, label)}</div>)}
    </div>
  )
  
  const championControl = <div className="flex min-w-[180px] flex-1 flex-col justify-center"><h3 className="mb-2 text-center text-base font-black uppercase text-white">Campeón</h3><div className="rounded-lg border border-amber-400/50 bg-[color:var(--pt-pitch)] p-2"><select aria-label={`Elegir campeón ${tournamentDisplayName(competition)}`} value={champion} onChange={(event) => onChampionChange(event.target.value)} className="w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-1.5 text-xs font-bold text-white outline-none"><option value="" className="bg-[color:var(--pt-surface-hover)]">Elegir equipo</option>{players.map((player) => <option key={player.id} value={player.id} className="bg-[color:var(--pt-surface-hover)]">{countryFlag(player.name)} {player.name}</option>)}</select></div></div>

  return (
    <section className="bracket-card mt-6 mb-10 overflow-hidden rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-deep)] p-3 pb-8 sm:p-4 sm:pb-10">
      <div className="mb-4">
        <h2 className="text-lg font-black text-white">Cuadro de eliminación</h2>
        <p className="text-xs text-emerald-200">{isSingleFinal ? 'Final' : isEuropaLeague ? 'Cuartos y semifinales a ida y vuelta · final a partido único' : ['Champions League', 'UEFA Champions League', 'Libertadores'].includes(competition) ? 'Cuartos y semifinales a ida y vuelta · final a partido único' : hasRound16 || hasQuarterfinals ? hasRound16 ? 'Octavos, cuartos de final, semifinales y final' : 'Cuartos de final, semifinales y final' : 'Semifinales y final'}</p>
      </div>
      <div className="bracket-scroll overflow-x-auto pb-2">
        <div className={`mx-auto flex w-full items-stretch justify-center gap-4 ${isSingleFinal ? 'min-w-[280px] max-w-md' : 'min-w-[600px]'}`}>
          {isSingleFinal ? <>{column('Final', 'final', ['Final'])}{championControl}</> : <>{hasRound16 && column('Octavos', 'round16', ['Octavo 1', 'Octavo 2', 'Octavo 3', 'Octavo 4'])}{hasQuarterfinals && column('Cuartos de final', 'quarterfinals', ['Cuarto 1', 'Cuarto 2', 'Cuarto 3', 'Cuarto 4'])}{column('Semifinales', 'semifinals', ['Semifinal 1', 'Semifinal 2'])}{column('Final', 'final', ['Final'])}{championControl}</>}
        </div>
      </div>
    </section>
  )
}

function PlayerLeaderboards({ players, table, playerStats, bracket, competition, expanded, stacked = false, onToggle }: { players: Player[]; table: ReturnType<typeof calculateTable>; playerStats: Record<string, PlayerStat[]>; bracket: CopaVisualBracket; competition: string; expanded: { goals: boolean; assists: boolean }; stacked?: boolean; onToggle: (key: 'goals' | 'assists') => void }) {
  const teamPositions = new Map(table.map((team, index) => [team.id, index + 1]))
  const bracketProgress = ELIMINATION_TOURNAMENTS.has(competition) ? getBracketTeamProgress(bracket, competition) : new Map<string, number>()
  const entries = (field: 'goals' | 'assists') => {
    const allEntries = players.flatMap((team) => (playerStats[team.id] ?? []).filter((player) => player[field] > 0).map((player) => ({ ...player, team: team.name, teamId: team.id })))
    const firstPlaceValue = Math.max(...allEntries.map((entry) => entry[field]), 0)
    return allEntries.sort((a, b) => {
      const valueDifference = b[field] - a[field]
      if (valueDifference !== 0) return valueDifference
      if (a[field] !== firstPlaceValue || b[field] !== firstPlaceValue) return a.name.localeCompare(b.name)
      const roundDifference = (bracketProgress.get(b.teamId) ?? 0) - (bracketProgress.get(a.teamId) ?? 0)
      if (roundDifference !== 0) return roundDifference
      const teamDifference = (teamPositions.get(a.teamId) ?? Number.MAX_SAFE_INTEGER) - (teamPositions.get(b.teamId) ?? Number.MAX_SAFE_INTEGER)
      if (teamDifference !== 0) return teamDifference
      return a.penalties - b.penalties || a.name.localeCompare(b.name)
    })
  }
  const renderBoard = (title: string, field: 'goals' | 'assists', label: string) => {
    const rows = entries(field)
    const visibleRows = expanded[field] ? rows : rows.slice(0, 5)
    return <section className="overflow-hidden rounded-xl border border-[color:var(--pt-accent)]/70 bg-[color:var(--pt-deep)]"><div className="border-b border-[color:var(--pt-accent)]/60 px-4 py-3"><h2 className="text-lg font-black">{title}</h2><p className="text-xs text-emerald-100">Top de la competencia</p></div><div className="w-full overflow-hidden"><table className="w-full table-fixed text-left text-xs sm:text-sm"><thead className="bg-[color:var(--pt-head)] text-xs uppercase tracking-wider text-emerald-200"><tr><th className="w-12 px-2 py-3 sm:px-4">Pos</th><th className="px-2 py-3 sm:px-4">Jugador</th><th className="w-24 whitespace-nowrap px-2 py-3 text-center sm:px-3">{label}</th>{field === 'goals' && <th className="w-24 whitespace-nowrap px-2 py-3 text-center sm:px-3">Penales</th>}</tr></thead><tbody>{visibleRows.map((player, index) => <tr key={`${field}-${player.id}`} className={`border-t border-[color:var(--pt-accent)]/40 ${index % 2 === 0 ? 'bg-[color:var(--pt-panel)]' : 'bg-[color:var(--pt-panel-deep)]'}`}><td className="w-10 px-2 py-2 font-bold"><span className={`inline-flex size-7 items-center justify-center rounded-full ${index === 0 ? 'bg-yellow-400 text-slate-950' : 'text-emerald-100'}`}>{index + 1}</span></td><td className="truncate px-2 py-2 font-semibold"><span className="mr-1.5 inline-flex align-middle" aria-hidden="true">{countryFlag(player.team)}</span>{player.name}</td><td className="w-24 whitespace-nowrap px-2 py-2 text-center font-black sm:px-3">{player[field]}</td>{field === 'goals' && <td className="w-24 whitespace-nowrap px-2 py-2 text-center font-black sm:px-3">{player.penalties}</td>}</tr>)}{rows.length === 0 && <tr><td colSpan={field === 'goals' ? 4 : 3} className="px-5 py-8 text-center text-sm text-emerald-200">Todavía no hay jugadores con {field === 'goals' ? 'goles' : 'asistencias'} registrados.</td></tr>}</tbody></table></div>{rows.length > 5 && <button type="button" onClick={() => onToggle(field)} className="w-full border-t border-[color:var(--pt-accent)]/50 px-5 py-3 text-sm font-bold text-emerald-100 hover:bg-[color:var(--pt-surface)]">{expanded[field] ? 'Ver menos' : 'Ver más'}</button>}</section>
  }
  return <section className={`mt-6 grid items-start gap-5 ${stacked ? '' : 'md:grid-cols-2'}`}>{renderBoard('Tabla de goleadores', 'goals', 'Goles')}{renderBoard('Tabla de asistencias', 'assists', 'Asistencias')}</section>
}



function TeamStatsPanel({ seasonLabel, knownPlayerNames, teams, selectedTeamId, onSelectTeam, stats, newPlayer, setNewPlayer, onAdd, onUpdate, onRemove, tournament, teamGroups, newTeamName, setNewTeamName, newTeamGroup, setNewTeamGroup, onAddTeam, onRemoveTeam }: { seasonLabel?: string; knownPlayerNames: string[]; teams: Player[]; selectedTeamId: string; onSelectTeam: (id: string) => void; stats: PlayerStat[]; newPlayer: { name: string; goals: string; assists: string; penalties: string; yellowCards: string; redCards: string; injuries: string }; setNewPlayer: React.Dispatch<React.SetStateAction<{ name: string; goals: string; assists: string; penalties: string; yellowCards: string; redCards: string; injuries: string }>>; onAdd: (event: React.FormEvent) => void; onUpdate: (teamId: string, statId: string, field: StatField, value: string) => void; onRemove: (teamId: string, statId: string) => void; tournament: string; teamGroups: Record<string, TournamentGroup>; newTeamName: string; setNewTeamName: (value: string) => void; newTeamGroup: TournamentGroup; setNewTeamGroup: (value: TournamentGroup) => void; onAddTeam: (event: React.FormEvent) => void; onRemoveTeam: (id: string) => void }) {
  const [isPlayerSuggestionOpen, setIsPlayerSuggestionOpen] = useState(false)
  const [activePlayerSuggestion, setActivePlayerSuggestion] = useState(0)
  const normalizedPlayerQuery = newPlayer.name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
  const playerNameSuggestions = normalizedPlayerQuery ? knownPlayerNames.filter((name) => {
    const normalizedName = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase()
    return normalizedName.includes(normalizedPlayerQuery)
  }) : knownPlayerNames
  const choosePlayerName = (name: string) => {
    setNewPlayer((current) => ({ ...current, name }))
    setIsPlayerSuggestionOpen(false)
    setActivePlayerSuggestion(0)
  }
  const fields: { key: StatField; label: ReactNode }[] = [{ key: 'goals', label: 'Goles' }, { key: 'penalties', label: 'Penales' }, { key: 'assists', label: 'Asist.' }, { key: 'yellowCards', label: <span aria-label="Tarjetas amarillas" title="Tarjetas amarillas" className="mx-auto block h-4 w-3 rounded-sm bg-yellow-400" /> }, { key: 'redCards', label: <span aria-label="Tarjetas rojas" title="Tarjetas rojas" className="mx-auto block h-4 w-3 rounded-sm bg-red-500" /> }, { key: 'injuries', label: 'Lesiones' }]
  return <section className="space-y-5"><form onSubmit={onAddTeam} className="flex flex-wrap items-end gap-2 rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-4"><label className="flex-1 text-xs font-bold text-emerald-100">Nuevo equipo<input required value={newTeamName} onChange={(event) => setNewTeamName(event.target.value)} placeholder="Nombre del equipo" className="mt-1 block w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-3 py-2.5 text-sm text-white placeholder:text-emerald-200" /></label>{getTournamentGroupLabels(tournament).length > 0 && <label className="text-xs font-bold text-emerald-100">Grupo<select value={newTeamGroup} onChange={(event) => setNewTeamGroup(event.target.value as TournamentGroup)} className="mt-1 block rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-3 py-2.5 text-sm text-white">{getTournamentGroupLabels(tournament).map((group) => <option key={group} value={group}>Grupo {group}</option>)}</select></label>}<Button type="submit" size="sm" className="bg-[color:var(--pt-border)] text-white hover:bg-[color:var(--pt-surface-strong)]"><CirclePlus data-icon="inline-start" />Agregar equipo</Button></form><div className="grid gap-5 xl:grid-cols-[240px_1fr]"><div className="rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-4"><h2 className="mb-3 font-bold">Equipos</h2><div className="flex gap-2 overflow-x-auto xl:flex-col">{teams.map((team) => <div key={team.id} className="flex items-center gap-2"><button type="button" onClick={() => onSelectTeam(team.id)} className={`flex min-w-max flex-1 items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold ${selectedTeamId === team.id ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-surface)]'}`}><span className="mr-2" aria-hidden="true">{countryFlag(team.name)}</span>{team.name}{seasonLabel && <span className="text-xs text-emerald-200">{seasonLabel}</span>}{['Copa Am��rica', 'Eurocopa'].includes(tournament) && <span className="ml-auto text-xs text-emerald-200">Grupo {teamGroups[team.id] ?? 'A'}</span>}</button><button type="button" onClick={() => onRemoveTeam(team.id)} aria-label={`Eliminar equipo ${team.name}`} className="rounded-lg p-2 text-emerald-200 hover:bg-red-500/15 hover:text-red-300"><Trash2 className="size-4" /></button></div>)}</div></div><div className="rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-5"><div className="mb-4 flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-lg font-bold">Estadísticas de {teams.find((team) => team.id === selectedTeamId)?.name}</h2><p className="text-sm text-emerald-100">Agregá jugadores y actualizá sus datos después de cada partido.</p></div><form onSubmit={onAdd} className="flex flex-wrap gap-2"><div className="relative"><input required value={newPlayer.name} onFocus={() => { setIsPlayerSuggestionOpen(true); setActivePlayerSuggestion(-1) }} onBlur={() => setIsPlayerSuggestionOpen(false)} onChange={(event) => { setNewPlayer((current) => ({ ...current, name: event.target.value })); setIsPlayerSuggestionOpen(true); setActivePlayerSuggestion(-1) }} onKeyDown={(event) => { if (event.key === 'Escape') setIsPlayerSuggestionOpen(false); if (event.key === 'Enter' && (event.nativeEvent.isComposing || event.keyCode === 229)) { event.preventDefault(); return } if (event.key === 'ArrowDown' && playerNameSuggestions.length > 0) { event.preventDefault(); setIsPlayerSuggestionOpen(true); setActivePlayerSuggestion((current) => current < 0 ? 0 : Math.min(current + 1, playerNameSuggestions.length - 1)) } if (event.key === 'ArrowUp' && playerNameSuggestions.length > 0) { event.preventDefault(); setActivePlayerSuggestion((current) => Math.max(current - 1, 0)) } if (event.key === 'Enter' && isPlayerSuggestionOpen && playerNameSuggestions.length > 0) { event.preventDefault(); choosePlayerName(playerNameSuggestions[activePlayerSuggestion] ?? playerNameSuggestions[0]) } }} aria-label="Nombre del jugador" role="combobox" aria-autocomplete="list" aria-expanded={isPlayerSuggestionOpen && playerNameSuggestions.length > 0} aria-controls="player-name-suggestions" aria-activedescendant={isPlayerSuggestionOpen && playerNameSuggestions[activePlayerSuggestion] ? `player-name-suggestion-${activePlayerSuggestion}` : undefined} placeholder="Nombre del jugador" className="rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-3 py-2 text-sm text-white placeholder:text-emerald-200" />{isPlayerSuggestionOpen && playerNameSuggestions.length > 0 && <div id="player-name-suggestions" role="listbox" className="absolute left-0 top-full z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-1 shadow-xl">{playerNameSuggestions.map((name, index) => <button key={name} id={`player-name-suggestion-${index}`} type="button" role="option" aria-selected={activePlayerSuggestion === index} onMouseDown={(event) => event.preventDefault()} onMouseEnter={() => setActivePlayerSuggestion(index)} onClick={() => choosePlayerName(name)} className={`block w-full rounded-md px-3 py-2 text-left text-sm text-white ${activePlayerSuggestion === index ? 'bg-[color:var(--pt-border)]' : 'hover:bg-[color:var(--pt-surface)]'}`}>{name}</button>)}</div>}</div>{fields.map((field) => <input key={field.key} type="number" min="0" aria-label={field.key === 'yellowCards' ? 'Tarjetas amarillas' : field.key === 'redCards' ? 'Tarjetas rojas' : String(field.label)} value={newPlayer[field.key]} onChange={(event) => setNewPlayer((current) => ({ ...current, [field.key]: event.target.value }))} className="w-20 rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-2 py-2 text-center text-sm text-white" />)}<Button type="submit" size="sm" className="bg-[color:var(--pt-border)] text-white hover:bg-[color:var(--pt-surface-strong)]"><CirclePlus data-icon="inline-start" />Agregar</Button></form></div><div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="bg-[color:var(--pt-head)] text-xs uppercase tracking-wider text-emerald-200"><tr><th className="px-4 py-3">Jugador</th>{fields.map((field) => <th key={field.key} className="px-3 py-3 text-center">{field.label}</th>)}<th className="px-3 py-3 text-center">Acción</th></tr></thead><tbody>{stats.map((stat) => <tr key={stat.id} className="border-t border-[color:var(--pt-accent)]/40"><td className="px-4 py-3 font-bold">{stat.name}</td>{fields.map((field) => <td key={field.key} className="px-2 py-2 text-center"><input type="number" min="0" aria-label={`${field.label} de ${stat.name}`} value={stat[field.key]} onChange={(event) => onUpdate(selectedTeamId, stat.id, field.key, event.target.value)} className="w-16 rounded-md border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-2 py-1 text-center text-white" /></td>)}<td className="px-3 py-2 text-center"><button type="button" onClick={() => onRemove(selectedTeamId, stat.id)} aria-label={`Eliminar a ${stat.name}`} className="text-emerald-200 hover:text-red-300"><Trash2 className="size-4" /></button></td></tr>)}</tbody></table>{stats.length === 0 && <p className="p-8 text-center text-sm text-emerald-200">Todavía no hay jugadores cargados para este equipo.</p>}</div></div></div></section>
}

function UpcomingMatches({ players, matches, getPlayer, onAddUpcoming, onRemoveUpcoming, canEdit }: { players: Player[]; matches: Match[]; getPlayer: (id: string) => Player | { name: string; initials: string; color: string }; onAddUpcoming: () => void; onRemoveUpcoming: (id: number) => void; canEdit: boolean }) {
  const upcoming = matches.filter((match) => match.status === 'upcoming')
  return <section className="upcoming-matches mt-6 mb-6 overflow-hidden rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]"><div className="flex flex-col gap-3 border-b border-[color:var(--pt-accent)]/50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="text-lg font-bold">Próximos partidos</h2><p className="text-xs text-emerald-100">Partidos programados para las próximas fechas.</p></div><button type="button" onClick={onAddUpcoming} className="inline-flex items-center justify-center gap-2 rounded-lg bg-[color:var(--pt-border)] px-3 py-2 text-sm font-bold text-white hover:bg-[color:var(--pt-surface-strong)]"><CirclePlus className="size-4" />Agregar próximo partido</button></div><div className="w-full overflow-hidden"><table className="copa-group-table w-full table-fixed text-left text-xs sm:text-sm"><thead><tr className="text-xs uppercase tracking-wider text-emerald-200"><th className="px-5 py-3">Fecha</th><th className="px-5 py-3">Local</th><th className="px-5 py-3 text-center">vs</th><th className="px-5 py-3">Visitante</th><th className="px-5 py-3">Jornada</th><th className="w-24 px-3 py-3 text-right">Borrar</th></tr></thead><tbody>{upcoming.map((match, index) => <tr key={`${match.home}-${match.away}-${index}`} className="border-t border-[color:var(--pt-accent)]/40"><td className="px-5 py-4 font-semibold text-emerald-100">{highlightAbandonment(match.date)}</td><td className="px-5 py-4 font-bold">{countryFlag(getPlayer(match.home).name)}{getPlayer(match.home).name}</td><td className="px-5 py-4 text-center font-black text-emerald-200">VS</td><td className="px-5 py-4 font-bold">{countryFlag(getPlayer(match.away).name)}{getPlayer(match.away).name}</td><td className="px-5 py-4 text-emerald-200">{highlightAbandonment(match.round)}</td><td className="px-3 py-4 text-right">{canEdit && <button type="button" onClick={() => onRemoveUpcoming(match.id)} aria-label={`Eliminar próximo partido de ${getPlayer(match.home).name} y ${getPlayer(match.away).name}`} title={canEdit ? 'Eliminar próximo partido' : 'Solo disponible para administradores'} className="inline-flex items-center gap-1 rounded-lg p-2 text-xs font-bold text-emerald-200 hover:bg-red-500/15 hover:text-red-300"><Trash2 className="size-4" /><span className="hidden sm:inline">Borrar</span></button>}</td></tr>)}</tbody></table></div></section>
}

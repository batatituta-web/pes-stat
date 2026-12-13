'use client'

import { normalizeTeamDisplayName } from '@/lib/team-name'

import { useState, type FormEvent, type ReactNode } from 'react'
import { ChartNoAxesCombined, CirclePlus, History, LayoutDashboard, Shield, Trash2, Trophy } from 'lucide-react'
import { CoachTrophyCabinet } from './coach-trophy-cabinet'
import { CoachPerformanceChart, type PerformanceGroup } from './coach-performance-chart'
import { CoachMatchHistory, type HistoryMatch } from './coach-match-history'
import { calculateTable, getCompletedLeagueChampion, getCompletedLeagueRelegation, isCompletedLeague } from '@/lib/league-standings'
import { findTeamCoach, isTournamentAssignedToCoach, normalizeTeamName, shortSeasonValue } from '@/lib/coach-match-probability'

const coaches = ['Wachimingo', 'Gaby_Gy', 'Sektor', 'Tapaia', 'VyteKing', 'Arieton', 'Angelios', 'Bot (NORMAL)', 'Bot (DIFICIL)']

type PlayerStat = { id: string; name: string; goals: number; assists: number; penalties: number; yellowCards: number; redCards: number; injuries: number }
type CoachTeam = { id: string; name: string; season: string; players: PlayerStat[] }
export type CoachTeams = Record<string, CoachTeam[]>
type BracketMatch = { home: string; away: string; homeGoals: string; awayGoals: string; secondLegHomeGoals?: string; secondLegAwayGoals?: string; date?: string; firstLegDate?: string; secondLegDate?: string }
type TournamentSnapshot = { players?: { id: string; name: string }[]; matches?: { home: string; away: string; homeGoals: number; awayGoals: number; date?: string; round?: string; status?: 'played' | 'upcoming' }[]; playerStats?: Record<string, PlayerStat[]>; copaChampion?: string; copaVisualBracket?: { round16: BracketMatch[]; quarterfinals: BracketMatch[]; semifinals: BracketMatch[]; final: BracketMatch } }

const leagueTournaments = new Set(['Premier League', 'La Liga', 'Serie A', 'Brasileirao', 'Liga Profesional Argentina', 'Liga Sudamericana'])

const fields: { key: keyof Omit<PlayerStat, 'id' | 'name'>; label: string }[] = [
  { key: 'goals', label: 'Goles' }, { key: 'penalties', label: 'Penales' }, { key: 'assists', label: 'Asist.' },
  { key: 'yellowCards', label: 'Amarillas' }, { key: 'redCards', label: 'Rojas' }, { key: 'injuries', label: 'Lesiones' },
]
const inputClass = 'mt-1 block w-full rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-3 py-2.5 text-sm text-white placeholder:text-emerald-200'

export function DtProfiles({ coachTeams, tournamentStates, canEdit, onChange, teamBadge, tournamentDisplayName }: { coachTeams: CoachTeams; tournamentStates: Record<string, TournamentSnapshot>; canEdit: boolean; onChange: (teams: CoachTeams) => void; teamBadge: (name: string) => ReactNode; tournamentDisplayName: (tournament: string) => string }) {
  const [coach, setCoach] = useState(coaches[0])
  const [tab, setTab] = useState<'Resumen' | 'Equipos'>('Resumen')
  const [activeSection, setActiveSection] = useState<'Palmarés' | 'Historial' | 'Estadísticas'>('Palmarés')
  const [selectedTeamId, setSelectedTeamId] = useState('')
  const [teamName, setTeamName] = useState('')
  const [season, setSeason] = useState('')
  const [playerName, setPlayerName] = useState('')
  const [error, setError] = useState('')
  const teams = coachTeams[coach] ?? []
  const selectedTeam = teams.find((team) => team.id === selectedTeamId) ?? teams[0]
  const summaryTeams = teams.filter((team, index) => teams.findIndex((item) => normalizeTeamName(item.name) === normalizeTeamName(team.name)) === index)
  const trophies = Object.entries(tournamentStates).flatMap(([key, state]) => {
    const [tournament, tournamentSeason] = key.split('::')
    if (!tournamentSeason) return []
    const champion = leagueTournaments.has(tournament)
      ? getCompletedLeagueChampion(state.players ?? [], state.matches ?? [])
      : state.players?.find((player) => player.id === state.copaChampion)
    if (!champion) return []
    const coachTeam = teams.find((team) => normalizeTeamName(team.name) === normalizeTeamName(champion.name) && shortSeasonValue(team.season) === shortSeasonValue(tournamentSeason) && isTournamentAssignedToCoach(coach, team.name, team.season, tournament))
    return coachTeam ? [{ tournament, season: shortSeasonValue(tournamentSeason) || tournamentSeason, team: champion.name }] : []
  })
  const goldenBoots = Object.entries(tournamentStates).flatMap(([key, state]) => {
    const [tournament, tournamentSeason] = key.split('::')
    const players = state.players ?? []
    if (!tournamentSeason || !leagueTournaments.has(tournament) || !isCompletedLeague(players, state.matches ?? [])) return []
    const positions = new Map(calculateTable(players, state.matches ?? []).map((team, index) => [team.id, index]))
    const scorers = players.flatMap((team) => (state.playerStats?.[team.id] ?? [])
      .filter((player) => player.goals > 0)
      .map((player) => ({ ...player, team })))
      .sort((a, b) => b.goals - a.goals || (positions.get(a.team.id) ?? Infinity) - (positions.get(b.team.id) ?? Infinity) || a.penalties - b.penalties || a.name.localeCompare(b.name))
    const winner = scorers[0]
    if (!winner || findTeamCoach(coachTeams, winner.team.name, tournamentSeason, tournament) !== coach) return []
    return [{ tournament, season: shortSeasonValue(tournamentSeason) || tournamentSeason, team: winner.team.name, kind: 'golden-boot' as const, player: winner.name, goals: winner.goals }]
  })
  const metavisionTrophies = Object.entries(tournamentStates).flatMap(([key, state]) => {
    const [tournament, tournamentSeason] = key.split('::')
    const players = state.players ?? []
    if (!tournamentSeason || !leagueTournaments.has(tournament) || !isCompletedLeague(players, state.matches ?? [])) return []
    const candidates = players.flatMap((team) => (state.playerStats?.[team.id] ?? [])
      .filter((player) => player.assists > 0)
      .map((player) => ({ ...player, team })))
    const mostAssists = Math.max(...candidates.map((player) => player.assists), 0)
    if (mostAssists === 0) return []
    return candidates
      .filter((player) => player.assists === mostAssists && findTeamCoach(coachTeams, player.team.name, tournamentSeason, tournament) === coach)
      .map((player) => ({ tournament, season: shortSeasonValue(tournamentSeason) || tournamentSeason, team: player.team.name, kind: 'metavision' as const, player: player.name, assists: player.assists }))
  })
  const relegations = Object.entries(tournamentStates).flatMap(([key, state]) => {
    const [tournament, tournamentSeason] = key.split('::')
    if (!tournamentSeason) return []
    const relegated = getCompletedLeagueRelegation(tournament, tournamentSeason, state.players ?? [], state.matches ?? [])
    if (!relegated) return []
    const coachTeam = teams.find((team) => normalizeTeamName(team.name) === normalizeTeamName(relegated.name) && shortSeasonValue(team.season) === shortSeasonValue(tournamentSeason) && isTournamentAssignedToCoach(coach, team.name, team.season, tournament))
    return coachTeam ? [{ tournament, season: shortSeasonValue(tournamentSeason) || tournamentSeason, team: relegated.name }] : []
  })
  const performanceGroups: PerformanceGroup[] = Object.entries(tournamentStates).flatMap(([key, state]) => {
    const [tournament, tournamentSeason] = key.split('::')
    if (!tournamentSeason) return []
    const season = shortSeasonValue(tournamentSeason) || tournamentSeason
    return (state.players ?? []).flatMap((player) => {
      const team = teams.find((item) => normalizeTeamName(item.name) === normalizeTeamName(player.name) && shortSeasonValue(item.season) === shortSeasonValue(tournamentSeason) && isTournamentAssignedToCoach(coach, item.name, item.season, tournament))
      if (!team) return []
      const matches: PerformanceGroup['matches'] = []
      const recordMatch = (home: string, away: string, homeGoals: number, awayGoals: number) => {
        if (!home || !away || home === away || !Number.isFinite(homeGoals) || !Number.isFinite(awayGoals)) return
        if (player.id === home) matches.push({ goalsFor: homeGoals, goalsAgainst: awayGoals })
        if (player.id === away) matches.push({ goalsFor: awayGoals, goalsAgainst: homeGoals })
      }
      for (const match of state.matches ?? []) {
        if (match.status === 'played') recordMatch(match.home, match.away, match.homeGoals, match.awayGoals)
      }
      const bracket = state.copaVisualBracket
      if (bracket) {
        for (const round of ['round16', 'quarterfinals', 'semifinals', 'final'] as const) {
          const roundMatches = bracket[round]
          for (const match of Array.isArray(roundMatches) ? roundMatches : [roundMatches]) {
            if (!match) continue
            if (match.homeGoals !== '' && match.awayGoals !== '' && match.homeGoals != null && match.awayGoals != null) recordMatch(match.home, match.away, Number(match.homeGoals), Number(match.awayGoals))
            if (round !== 'final' && ['Champions League', 'Europa League', 'UEFA Champions League', 'Libertadores', 'Sudamericana'].includes(tournament) && match.secondLegHomeGoals != null && match.secondLegHomeGoals !== '' && match.secondLegAwayGoals != null && match.secondLegAwayGoals !== '') recordMatch(match.away, match.home, Number(match.secondLegHomeGoals), Number(match.secondLegAwayGoals))
          }
        }
      }
      return [{ team: normalizeTeamName(team.name), season, tournament, tournamentLabel: tournamentDisplayName(tournament), matches, playerStats: state.playerStats?.[player.id] ?? [] }]
    })
  })
  const historyMatches: HistoryMatch[] = Object.entries(tournamentStates).flatMap(([key, state]) => {
    const [tournament, tournamentSeason] = key.split('::')
    if (!tournamentSeason) return []
    const players = state.players ?? []
    const teamIds = new Set(players.filter((player) => teams.some((team) => normalizeTeamName(team.name) === normalizeTeamName(player.name) && shortSeasonValue(team.season) === shortSeasonValue(tournamentSeason) && isTournamentAssignedToCoach(coach, team.name, team.season, tournament))).map((player) => player.id))
    const results: HistoryMatch[] = []
    const recordMatch = (home: string, away: string, homeGoals: number, awayGoals: number, date: string | undefined, round: string) => {
      if (!home || !away || home === away || (!teamIds.has(home) && !teamIds.has(away)) || !Number.isFinite(homeGoals) || !Number.isFinite(awayGoals)) return
      const homeName = players.find((player) => player.id === home)?.name
      const awayName = players.find((player) => player.id === away)?.name
      if (!homeName || !awayName) return
      const coachedHome = teamIds.has(home)
      const rivalName = coachedHome ? awayName : homeName
      const rivalCoaches = coaches.filter((otherCoach) => otherCoach !== coach && (coachTeams[otherCoach] ?? []).some((team) => normalizeTeamName(team.name) === normalizeTeamName(rivalName) && shortSeasonValue(team.season) === shortSeasonValue(tournamentSeason) && isTournamentAssignedToCoach(otherCoach, team.name, team.season, tournament)))
      results.push({ home: homeName, away: awayName, homeGoals, awayGoals, coachedHome, rivalCoaches, date: date ?? '', round, tournament: tournamentDisplayName(tournament), season: shortSeasonValue(tournamentSeason) || tournamentSeason })
    }
    for (const match of state.matches ?? []) {
      if (match.status !== 'upcoming') recordMatch(match.home, match.away, match.homeGoals, match.awayGoals, match.date, match.round ?? '')
    }
    const bracket = state.copaVisualBracket
    if (bracket) {
      const roundNames = { round16: 'Octavos', quarterfinals: 'Cuartos', semifinals: 'Semifinales', final: 'Final' }
      for (const round of ['round16', 'quarterfinals', 'semifinals', 'final'] as const) {
        const roundMatches = bracket[round]
        const twoLegs = round !== 'final' && ['Champions League', 'Europa League', 'UEFA Champions League', 'Libertadores', 'Sudamericana'].includes(tournament)
        for (const match of Array.isArray(roundMatches) ? roundMatches : [roundMatches]) {
          if (!match) continue
          if (match.homeGoals != null && match.homeGoals !== '' && match.awayGoals != null && match.awayGoals !== '') recordMatch(match.home, match.away, Number(match.homeGoals), Number(match.awayGoals), match.firstLegDate || match.date, `${roundNames[round]}${twoLegs ? ' · Ida' : ''}`)
          if (twoLegs && match.secondLegHomeGoals != null && match.secondLegHomeGoals !== '' && match.secondLegAwayGoals != null && match.secondLegAwayGoals !== '') recordMatch(match.away, match.home, Number(match.secondLegHomeGoals), Number(match.secondLegAwayGoals), match.secondLegDate, `${roundNames[round]} · Vuelta`)
        }
      }
    }
    return results
  })
  const availableTeamNames = Array.from(new Set(Object.entries(tournamentStates).flatMap(([key, state]) => {
    const tournamentSeason = key.split('::')[1]
    return tournamentSeason && shortSeasonValue(tournamentSeason) === shortSeasonValue(season) ? (state.players ?? []).map((team) => team.name) : []
  }))).sort((a, b) => a.localeCompare(b))
  const tournamentResults = selectedTeam ? Object.entries(tournamentStates).flatMap(([key, state]) => {
    const [tournament, tournamentSeason] = key.split('::')
    if (!tournamentSeason || shortSeasonValue(tournamentSeason) !== shortSeasonValue(selectedTeam.season) || !isTournamentAssignedToCoach(coach, selectedTeam.name, selectedTeam.season, tournament)) return []
    const team = state.players?.find((player) => normalizeTeamName(player.name) === normalizeTeamName(selectedTeam.name))
    return team ? [{ tournament, players: state.playerStats?.[team.id] ?? [] }] : []
  }).sort((a, b) => a.tournament.localeCompare(b.tournament)) : []

  function updateTeams(next: CoachTeam[]) {
    if (canEdit) onChange({ ...coachTeams, [coach]: next })
  }

  function addTeam(event: FormEvent) {
    event.preventDefault()
    if (!canEdit) return
    const name = normalizeTeamDisplayName(teamName.trim())
    const match = season.trim().match(/^(\d{2}|\d{4})\s*\/\s*(\d{2}|\d{4})$/)
    if (!name || !match) { setError('Ingresá un equipo y una temporada con el formato 24/25 o 2024/2025.'); return }
    const shortSeason = `${match[1].slice(-2)}/${match[2].slice(-2)}`
    if (teams.some((team) => normalizeTeamName(team.name) === normalizeTeamName(name) && shortSeasonValue(team.season) === shortSeason)) {
      setError('Este equipo ya está agregado para esa temporada.'); return
    }
    const team: CoachTeam = { id: crypto.randomUUID(), name, season: shortSeason, players: [] }
    updateTeams([...teams, team])
    setSelectedTeamId(team.id)
    setTeamName('')
    setSeason('')
    setError('')
  }

  function updateSelectedTeam(update: (team: CoachTeam) => CoachTeam) {
    if (selectedTeam) updateTeams(teams.map((team) => team.id === selectedTeam.id ? update(team) : team))
  }

  function addPlayer(event: FormEvent) {
    event.preventDefault()
    const name = playerName.trim()
    if (!canEdit || !name || !selectedTeam) return
    updateSelectedTeam((team) => ({ ...team, players: [...(team.players ?? []), { id: crypto.randomUUID(), name, goals: 0, assists: 0, penalties: 0, yellowCards: 0, redCards: 0, injuries: 0 }] }))
    setPlayerName('')
  }

  return (
    <section aria-label="Perfiles DTs" className="mb-7">
      <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
        <h1 className="flex flex-wrap items-center gap-3 text-3xl font-black tracking-tight sm:text-4xl">
          <label htmlFor="coach-select">DT:</label>
          <select id="coach-select" value={coach} onChange={(event) => { setCoach(event.target.value); setSelectedTeamId(''); setError(''); setPlayerName('') }} className="h-10 rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] px-3 text-sm font-semibold text-emerald-100 outline-none focus:ring-2 focus:ring-[color:var(--pt-line)]">
            {coaches.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
        </h1>
        <div className="flex flex-col items-start gap-2 md:items-end">
          <nav aria-label="Vistas del perfil" className="inline-flex rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-1">
            {([['Resumen', LayoutDashboard], ['Equipos', Shield]] as const).map(([name, Icon]) => <button key={name} type="button" aria-pressed={tab === name} onClick={() => setTab(name)} className={`flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-bold transition-colors ${tab === name ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-surface-hover)]'}`}><Icon className="size-4" aria-hidden="true" />{name}</button>)}
          </nav>
          <nav aria-label="Secciones del perfil" className="inline-flex max-w-full flex-wrap rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-1">
            {([['Palmarés', Trophy], ['Historial', History], ['Estadísticas', ChartNoAxesCombined]] as const).map(([name, Icon]) => <button key={name} type="button" aria-pressed={activeSection === name && tab === 'Resumen'} onClick={() => { setActiveSection(name); setTab('Resumen') }} className={`flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-bold transition-colors ${activeSection === name && tab === 'Resumen' ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-surface-hover)]'}`}><Icon className="size-4" aria-hidden="true" />{name}</button>)}
          </nav>
        </div>
      </div>
      {tab === 'Resumen' ? (
        <div className="mt-6 flex flex-col gap-8">
        <div className="flex flex-col items-start gap-6 sm:flex-row">
          {coach === 'Wachimingo' && <img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-L5xTHrWz9XYncKG9K8t1GVGbMbtlDW.png" alt="Retrato de Wachimingo" className="aspect-square w-full max-w-64 rounded-xl object-cover" />}
          {coach === 'Arieton' && <img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-oLlnljAe4ddu13GsEgMAxKjtNH7Vyz.png" alt="Retrato de Arieton" className="aspect-square w-full max-w-64 rounded-xl object-cover" />}
  {coach === 'Gaby_Gy' && <img src="/images/gaby-gy.png" alt="Retrato de Gaby_Gy" className="aspect-square w-full max-w-64 rounded-xl object-cover" />}
  {coach === 'Sektor' && <img src="/images/sektor.png" alt="Imagen de perfil de Sektor" className="aspect-square w-full max-w-64 rounded-xl object-cover" />}
  {coach === 'Tapaia' && <img src="/images/tapaia.png" alt="Retrato de Tapaia" className="aspect-square w-full max-w-64 rounded-xl object-cover" />}
  {coach === 'VyteKing' && <img src="/images/vyteking.png" alt="Imagen de perfil de VyteKing" className="aspect-square w-full max-w-64 rounded-xl object-cover" />}
  {coach === 'Angelios' && <img src="/images/angelios.png" alt="Retrato de Angelios" className="aspect-square w-full max-w-64 rounded-xl object-cover" />}
          <div className="flex flex-col gap-3"><h2 className="text-xl font-bold">Equipos dirigidos:</h2>{summaryTeams.length ? <ul className="flex flex-wrap gap-2">{summaryTeams.map((team) => <li key={team.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-3 py-2 text-sm font-semibold">{teamBadge(team.name)}{team.name}<span className="sr-only">Temporadas:</span>{Array.from(new Set(teams.filter((item) => normalizeTeamName(item.name) === normalizeTeamName(team.name)).map((item) => shortSeasonValue(item.season) || item.season))).filter(Boolean).map((teamSeason) => <span key={teamSeason} className="rounded-md bg-[color:var(--pt-border)] px-2 py-1 text-xs text-white">{teamSeason}</span>)}</li>)}</ul> : <p className="text-sm text-emerald-100">Todavía no hay equipos agregados.</p>}
            {relegations.length > 0 && <section aria-label="Descensos registrados" className="flex flex-col gap-2 text-red-300"><h2 className="text-base font-bold">DESCENSOS REGISTRADOS:</h2><ul className="flex flex-wrap gap-2">{relegations.map((relegation) => <li key={`${relegation.tournament}::${relegation.season}::${relegation.team}`} className="flex items-center gap-2 rounded-lg border border-red-400/60 bg-red-950 px-3 py-2 text-sm font-semibold text-red-100">{teamBadge(relegation.team)}<span>{relegation.team} · {relegation.season} <span className="font-normal">({tournamentDisplayName(relegation.tournament)})</span></span></li>)}</ul></section>}
          </div>
        </div>
        {activeSection === 'Historial' && <CoachMatchHistory key={coach} matches={historyMatches} opponents={coaches.filter((name) => name !== coach)} teamBadge={teamBadge} />}
        {activeSection === 'Estadísticas' && <div className="flex flex-col gap-6">
          <CoachPerformanceChart key={`coach-${coach}`} name={coach} kind="coach" groups={performanceGroups} seasons={teams.map((team) => shortSeasonValue(team.season) || team.season)} />
          {summaryTeams.length > 0 && <section aria-label="Rendimiento de los equipos" className="flex flex-col gap-4">
            <h2 className="text-xl font-bold">Rendimiento por equipo</h2>
            {summaryTeams.map((team) => <CoachPerformanceChart key={`${coach}-${normalizeTeamName(team.name)}`} name={team.name} kind="team" badge={teamBadge(team.name)} groups={performanceGroups.filter((group) => group.team === normalizeTeamName(team.name))} seasons={teams.filter((item) => normalizeTeamName(item.name) === normalizeTeamName(team.name)).map((item) => shortSeasonValue(item.season) || item.season)} />)}
          </section>}
        </div>}
        {activeSection === 'Palmarés' && <CoachTrophyCabinet trophies={[...trophies, ...goldenBoots, ...metavisionTrophies]} teamBadge={teamBadge} tournamentDisplayName={tournamentDisplayName} />}
        </div>
      ) : (
        <div className="corner-style-surface mt-6 flex flex-col gap-5">
          {canEdit && <form onSubmit={addTeam} className="flex flex-wrap items-end gap-2 rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-4">
            <label className="min-w-40 flex-1 text-xs font-bold text-emerald-100">Nuevo equipo<input required list="available-coach-teams" value={teamName} onChange={(event) => setTeamName(event.target.value)} placeholder="Nombre del equipo" className={inputClass} /><datalist id="available-coach-teams">{availableTeamNames.map((name) => <option key={name} value={name} />)}</datalist></label>
            <label className="w-36 text-xs font-bold text-emerald-100">Temporada<input required value={season} onChange={(event) => setSeason(event.target.value)} placeholder="24/25" className={inputClass} /></label>
            <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[color:var(--pt-border)] px-3 py-2.5 text-sm font-bold text-white hover:bg-[color:var(--pt-surface-strong)]"><CirclePlus className="size-4" />Agregar equipo</button>
            {error && <p role="alert" className="w-full text-sm text-white">{error}</p>}
          </form>}
          <div className="grid items-start gap-5 xl:grid-cols-[240px_1fr]">
            <div className="rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] p-4"><h2 className="mb-3 font-bold">Equipos</h2><div className="flex gap-2 overflow-x-auto xl:flex-col">{teams.length ? teams.map((team) => <div key={team.id} className="flex shrink-0 items-center gap-2 xl:min-w-0 xl:shrink"><button type="button" aria-pressed={selectedTeam?.id === team.id} onClick={() => setSelectedTeamId(team.id)} className={`flex min-w-0 flex-1 items-center gap-2 rounded-xl px-3 py-3 text-left text-sm font-semibold ${selectedTeam?.id === team.id ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-surface)]'}`}>{teamBadge(team.name)}{team.name} {team.season}</button>{canEdit && <button type="button" aria-label={`Eliminar ${team.name} ${team.season}`} onClick={() => updateTeams(teams.filter((item) => item.id !== team.id))} className="rounded-lg p-2 text-emerald-100 hover:bg-[color:var(--pt-surface)]"><Trash2 className="size-4" /></button>}</div>) : <p className="text-sm text-emerald-100">Todavía no hay equipos agregados.</p>}</div></div>
            {selectedTeam && <div className="overflow-hidden rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]">
              <div className="flex items-center gap-2 border-b border-[color:var(--pt-accent)] px-5 py-4"><span aria-hidden="true">{teamBadge(selectedTeam.name)}</span><h2 className="font-bold">{selectedTeam.name} {selectedTeam.season}</h2></div>
              <div className="flex flex-col gap-4 p-4">
                <h3 className="font-bold">Estadísticas por torneo</h3>
                {tournamentResults.length ? tournamentResults.map((result) => <section key={result.tournament} className="overflow-x-auto rounded-xl border border-[color:var(--pt-accent)]">
                  <h4 className="px-3 py-3 font-semibold">{tournamentDisplayName(result.tournament)}</h4>
                  <table className="w-full text-left text-sm"><thead><tr><th className="px-3 py-2">Jugador</th>{fields.map((field) => <th key={field.key} className="px-3 py-2 text-center">{field.label}</th>)}</tr></thead><tbody>{result.players.map((player) => <tr key={player.id}><td className="min-w-40 px-3 py-2 font-semibold">{player.name}</td>{fields.map((field) => <td key={field.key} className="px-3 py-2 text-center">{player[field.key]}</td>)}</tr>)}</tbody></table>
                  {!result.players.length && <p className="px-3 pb-3 text-sm text-emerald-100">Todavía no hay jugadores cargados en este torneo.</p>}
                </section>) : <p className="text-sm text-emerald-100">No se encontró este equipo en los torneos de la temporada. Comprobá que el nombre coincida con el del torneo.</p>}
              </div>
              {(canEdit || (selectedTeam.players ?? []).length > 0) && <h3 className="border-t border-[color:var(--pt-accent)] px-4 pt-4 font-bold">Estadísticas cargadas manualmente</h3>}
              {canEdit && <form onSubmit={addPlayer} className="flex flex-wrap items-end gap-2 p-4"><label className="min-w-40 flex-1 text-xs font-bold text-emerald-100">Nuevo jugador<input required value={playerName} onChange={(event) => setPlayerName(event.target.value)} placeholder="Nombre del jugador" className={inputClass} /></label><button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[color:var(--pt-border)] px-3 py-2.5 text-sm font-bold text-white hover:bg-[color:var(--pt-surface-strong)]"><CirclePlus className="size-4" />Agregar jugador</button></form>}
              {(canEdit || (selectedTeam.players ?? []).length > 0) && <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th className="px-3 py-3">Jugador</th>{fields.map((field) => <th key={field.key} className="px-3 py-3 text-center">{field.label}</th>)}{canEdit && <th className="px-3 py-3"><span className="sr-only">Eliminar</span></th>}</tr></thead><tbody>{(selectedTeam.players ?? []).map((player) => <tr key={player.id}><td className="min-w-40 px-3 py-2 font-semibold">{player.name}</td>{fields.map((field) => <td key={field.key} className="px-2 py-2 text-center">{canEdit ? <input type="number" min="0" step="1" aria-label={`${field.label} de ${player.name}`} value={player[field.key]} onChange={(event) => { const value = Math.max(0, Math.floor(Number(event.target.value) || 0)); updateSelectedTeam((team) => ({ ...team, players: team.players.map((item) => item.id === player.id ? { ...item, [field.key]: value } : item) })) }} className="w-16 rounded-md border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-2 py-1 text-center text-white" /> : player[field.key]}</td>)}{canEdit && <td className="px-3 py-2"><button type="button" aria-label={`Eliminar jugador ${player.name}`} onClick={() => updateSelectedTeam((team) => ({ ...team, players: team.players.filter((item) => item.id !== player.id) }))} className="rounded-lg p-2 text-emerald-100 hover:bg-[color:var(--pt-surface)]"><Trash2 className="size-4" /></button></td>}</tr>)}</tbody></table>{!(selectedTeam.players ?? []).length && <p className="px-5 py-6 text-center text-sm text-emerald-100">Todavía no hay jugadores en este equipo.</p>}</div>}
            </div>}
          </div>
        </div>
      )}
    </section>
  )
}

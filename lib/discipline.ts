export type MatchCards = { teamId: string; playerId: string; yellow: number; red: number; injuries?: number }
export type DisciplineBaseline = { yellow: 0 | 1; suspended: boolean; ignoredMatchIds: number[] }
export type DisciplinePlayer = { id: string; name: string; yellowCards: number; redCards: number; injuries?: number; disciplineBaseline?: DisciplineBaseline }
export type DisciplineMatch = { id: number; home: string; away: string; round: string; date?: string; competition?: string; status?: 'played' | 'upcoming'; cards?: MatchCards[] }
export type DisciplineStatus = { yellow: number; suspended: boolean; injured: boolean; yellowThresholdReached: boolean }

const playerKey = (teamId: string, playerId: string) => `${teamId}\u0000${playerId}`

function roundOrder(round: string) {
  const value = round.toLowerCase()
  if (value.includes('octav')) return 10000
  if (value.includes('cuart')) return 10001
  if (value.includes('semi')) return 10002
  if (value.includes('final')) return 10003
  return Number(value.match(/\d+/)?.[0] ?? 9999)
}

function matchDateOrder(date?: string) {
  if (!date || (!/^\d{4}-\d{2}-\d{2}/.test(date) && !/\b(?:19|20)\d{2}\b/.test(date))) return undefined
  const timestamp = Date.parse(date)
  return Number.isNaN(timestamp) ? undefined : timestamp
}

export function calculateDiscipline(matches: DisciplineMatch[], teams: Record<string, DisciplinePlayer[]>) {
  const current: Record<string, DisciplineStatus> = {}
  const projected: Record<string, DisciplineStatus> = {}
  const suspensions: Record<number, Array<{ teamId: string; playerId: string; name: string; competition?: string }>> = {}
  const players = Object.entries(teams).flatMap(([teamId, teamPlayers]) => teamPlayers.map((player) => ({ teamId, player, key: playerKey(teamId, player.id) })))
  const unverified: Record<string, boolean> = {}
  for (const { teamId, key, player } of players) {
    const recorded = matches.flatMap((match) => match.cards ?? []).filter((card) => card.teamId === teamId && card.playerId === player.id).reduce((sum, card) => ({ yellow: sum.yellow + card.yellow, red: sum.red + card.red }), { yellow: 0, red: 0 })
    unverified[key] = !player.disciplineBaseline && (player.yellowCards > recorded.yellow || player.redCards > recorded.red)
    const initial = { yellow: player.disciplineBaseline?.yellow ?? 0, suspended: player.disciplineBaseline?.suspended ?? false, injured: false, yellowThresholdReached: false }
    current[key] = { ...initial }
    projected[key] = { ...initial }
  }
  const ordered = [...matches].sort((a, b) => {
    const dateA = matchDateOrder(a.date)
    const dateB = matchDateOrder(b.date)
    if (dateA != null && dateB != null && dateA !== dateB) return dateA - dateB
    if ((dateA == null || dateB == null) && a.status !== b.status) return a.status === 'played' ? -1 : 1
    if (dateA != null && dateB == null) return -1
    if (dateA == null && dateB != null) return 1
    return roundOrder(a.round) - roundOrder(b.round) || a.id - b.id
  })
  for (const match of ordered) {
    for (const { teamId, player, key } of players) {
      if (teamId !== match.home && teamId !== match.away) continue
      if (player.disciplineBaseline?.ignoredMatchIds.includes(match.id)) continue
      const actual = current[key]
      const prediction = projected[key]
      if (match.status === 'upcoming') {
        if (prediction.suspended || prediction.injured) {
          ;(suspensions[match.id] ??= []).push({ teamId, playerId: player.id, name: player.name, competition: match.competition })
          prediction.suspended = false
          prediction.injured = false
        }
        continue
      }
      const cards = match.cards?.find((entry) => entry.teamId === teamId && entry.playerId === player.id)
      for (const state of [actual, prediction]) {
        if (state.suspended) state.suspended = false
        if (state.injured) state.injured = false
        state.yellowThresholdReached = false
        const yellows = state.yellow + (cards?.yellow ?? 0)
        state.yellow = yellows % 2
        state.yellowThresholdReached = yellows >= 2
        if (state.yellowThresholdReached || (cards?.red ?? 0) > 0) state.suspended = true
        state.injured = (cards?.injuries ?? 0) > 0
      }
    }
  }
  return { current, suspensions, unverified, playerKey }
}

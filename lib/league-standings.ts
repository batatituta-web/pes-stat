type StandingTeam = { id: string; name: string }
type StandingMatch = { home: string; away: string; homeGoals: number; awayGoals: number; status?: 'played' | 'upcoming' }

export function calculateTable<T extends StandingTeam>(players: T[], matches: StandingMatch[]) {
  const stats = Object.fromEntries(players.map((player) => [player.id, { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0 }]))
  matches.filter((match) => match.status === 'played').forEach(({ home, away, homeGoals, awayGoals }) => {
    if (!stats[home] || !stats[away]) return
    stats[home].played += 1; stats[away].played += 1
    stats[home].gf += homeGoals; stats[home].ga += awayGoals
    stats[away].gf += awayGoals; stats[away].ga += homeGoals
    if (homeGoals > awayGoals) { stats[home].won += 1; stats[away].lost += 1; stats[home].points += 3 }
    else if (homeGoals < awayGoals) { stats[away].won += 1; stats[home].lost += 1; stats[away].points += 3 }
    else { stats[home].drawn += 1; stats[away].drawn += 1; stats[home].points += 1; stats[away].points += 1 }
  })
  return players.map((player) => ({ ...player, ...stats[player.id], gd: stats[player.id].gf - stats[player.id].ga })).sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf)
}

export function getCompletedLeagueChampion<T extends StandingTeam>(players: T[], matches: StandingMatch[]) {
  if (players.length < 2 || matches.some((match) => match.status !== 'played')) return undefined
  const playedPairs = new Set(matches.filter((match) => match.home !== match.away).map((match) => [match.home, match.away].sort().join('\0')))
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      if (!playedPairs.has([players[i].id, players[j].id].sort().join('\0'))) return undefined
    }
  }
  const [champion, runnerUp] = calculateTable(players, matches)
  if (champion.points === runnerUp.points && champion.gd === runnerUp.gd && champion.gf === runnerUp.gf) return undefined
  return champion
}

'use client'

import type { DisciplinePlayer, MatchCards } from '@/lib/discipline'

type Team = { id: string; name: string }

type Props = {
  home: Team | undefined
  away: Team | undefined
  playerStats: Record<string, DisciplinePlayer[]>
  cards: MatchCards[]
  canEdit: boolean
  onChange: (teamId: string, playerId: string, field: 'yellow' | 'red', value: number) => void
}

export function MatchDiscipline({ home, away, playerStats, cards, canEdit, onChange }: Props) {
  return <div className="flex flex-col gap-3 rounded-lg border border-[color:var(--pt-accent)] p-3">
    <div><h3 className="text-sm font-bold">Tarjetas del partido</h3><p className="text-xs text-emerald-100">Dos amarillas o una roja suspenden para el próximo partido del equipo. Un jugador marcado como lesionado no juega los próximos partidos. El contador de lesiones conserva el total histórico; cambiá su disponibilidad en Jugadores al recuperarse. Al registrar tarjetas se suman a los totales; evitá volver a cargar las que ya estaban incluidas.</p></div>
    {[home, away].filter((team): team is Team => Boolean(team)).map((team) => <div key={team.id} className="flex flex-col gap-2">
      <p className="text-xs font-bold uppercase text-emerald-200">{team.name}</p>
      {(playerStats[team.id] ?? []).length === 0 ? <p className="text-xs text-emerald-100">Agregá jugadores en la sección Jugadores.</p> : (playerStats[team.id] ?? []).map((player) => {
        const card = cards.find((entry) => entry.teamId === team.id && entry.playerId === player.id)
        if (!canEdit && !card?.yellow && !card?.red) return null
        return <div key={player.id} className="flex flex-wrap items-center justify-between gap-2 text-sm"><span>{player.name}</span><div className="flex items-center gap-3">
          <label className="flex items-center gap-1 text-xs">Amarillas <select disabled={!canEdit} aria-label={`Amarillas de ${player.name}`} value={card?.yellow ?? 0} onChange={(event) => onChange(team.id, player.id, 'yellow', Number(event.target.value))} className="rounded border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-2 py-1 text-white"><option value={0}>0</option><option value={1}>1</option><option value={2}>2</option></select></label>
          <label className="flex items-center gap-1 text-xs">Rojas <select disabled={!canEdit} aria-label={`Rojas de ${player.name}`} value={card?.red ?? 0} onChange={(event) => onChange(team.id, player.id, 'red', Number(event.target.value))} className="rounded border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] px-2 py-1 text-white"><option value={0}>0</option><option value={1}>1</option></select></label>
        </div></div>
      })}
    </div>)}
  </div>
}

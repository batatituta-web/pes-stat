'use client'

import { useState } from 'react'
import type { DisciplinePlayer, DisciplineStatus } from '@/lib/discipline'

type Props = {
  teamName: string
  players: DisciplinePlayer[]
  statuses: Record<string, DisciplineStatus>
  unverified: Record<string, boolean>
  teamId: string
  canEdit: boolean
  onBaseline: (playerId: string, yellow: 0 | 1, suspended: boolean) => void
}

export function DisciplinePanel({ teamName, players, statuses, unverified, teamId, canEdit, onBaseline }: Props) {
  const [editing, setEditing] = useState<string | null>(null)
  const [yellow, setYellow] = useState<0 | 1>(0)
  const [suspended, setSuspended] = useState(false)
  const key = (playerId: string) => `${teamId}\u0000${playerId}`
  return <section className="mt-5 overflow-hidden rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)]">
    <div className="flex flex-col gap-1 border-b border-[color:var(--pt-accent)] px-5 py-4"><h2 className="font-bold">Control de tarjetas y lesiones · {teamName}</h2><p className="text-sm text-emerald-100">Las tarjetas y lesiones se acumulan en el historial. Para tarjetas anteriores sin detalle, usá «Ajustar» para indicar el estado actual.</p></div>
    {players.length === 0 ? <p className="p-5 text-sm text-emerald-100">Agregá jugadores para llevar el control disciplinario.</p> : <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-sm"><thead className="text-xs uppercase text-emerald-200"><tr><th className="px-4 py-3">Jugador</th><th className="px-4 py-3">Amarillas totales</th><th className="px-4 py-3">Rojas totales</th><th className="px-4 py-3">Lesiones acumuladas</th><th className="px-4 py-3">Amarillas acumuladas</th><th className="px-4 py-3">Próximo partido</th>{canEdit && <th className="px-4 py-3"><span className="sr-only">Ajustar estado</span></th>}</tr></thead><tbody>{players.map((player) => {
      const status = statuses[key(player.id)] ?? { yellow: 0, suspended: false, injured: false, yellowThresholdReached: false }
      return <tr key={player.id} className="border-t border-[color:var(--pt-accent)]/40"><td className="px-4 py-3 font-semibold">{player.name}</td><td className="px-4 py-3">{player.yellowCards}</td><td className="px-4 py-3">{player.redCards}</td><td className="px-4 py-3">{player.injuries ?? 0}</td><td className="px-4 py-3">{unverified[key(player.id)] ? 'Sin verificar' : `${status.yellowThresholdReached ? 2 : status.yellow} / 2`}</td><td className="px-4 py-3">{unverified[key(player.id)] ? 'Revisar historial' : status.injured ? 'No disponible por lesión en el próximo partido' : status.suspended ? 'Suspendido' : 'Habilitado'}</td>{canEdit && <td className="px-4 py-3"><button type="button" className="underline underline-offset-4" onClick={() => { setYellow(status.yellow as 0 | 1); setSuspended(status.suspended); setEditing(player.id) }}>Ajustar</button></td>}</tr>
    })}</tbody></table></div>}
    {canEdit && editing && <form className="flex flex-wrap items-end gap-3 border-t border-[color:var(--pt-accent)] p-4" onSubmit={(event) => { event.preventDefault(); onBaseline(editing, yellow, suspended); setEditing(null) }}>
      <p className="w-full text-sm text-emerald-100">Ajuste inicial de {players.find((player) => player.id === editing)?.name}: se conserva el historial y solo se tendrán en cuenta los partidos que se carguen después de este ajuste.</p>
      <label className="flex flex-col gap-1 text-sm">Amarillas acumuladas<select value={yellow} onChange={(event) => setYellow(Number(event.target.value) as 0 | 1)} className="rounded border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-2 text-white"><option value={0}>0</option><option value={1}>1</option></select></label>
      <label className="flex items-center gap-2 pb-2 text-sm"><input type="checkbox" checked={suspended} onChange={(event) => setSuspended(event.target.checked)} />Suspensión pendiente</label>
      <button className="rounded bg-[color:var(--pt-border)] px-3 py-2 text-sm font-bold text-white" type="submit">Guardar ajuste</button><button className="px-3 py-2 text-sm" type="button" onClick={() => setEditing(null)}>Cancelar</button>
    </form>}
  </section>
}

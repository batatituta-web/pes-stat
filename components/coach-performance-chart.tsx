'use client'

import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart } from 'recharts'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'

export type CoachMatch = { goalsFor: number; goalsAgainst: number }

const chartConfig = {
  value: { label: 'Puntuación', color: 'var(--chart-1)' },
} satisfies ChartConfig

type CoachPlayerStat = { assists: number; yellowCards: number; redCards: number }

export function CoachPerformanceChart({ matches, playerStats }: { matches: CoachMatch[]; playerStats: CoachPlayerStat[] }) {
  const total = matches.length
  const goals = matches.reduce((sum, match) => sum + match.goalsFor, 0)
  const conceded = matches.reduce((sum, match) => sum + match.goalsAgainst, 0)
  const assists = playerStats.reduce((sum, player) => sum + (Number(player.assists) || 0), 0)
  const yellowCards = playerStats.reduce((sum, player) => sum + (Number(player.yellowCards) || 0), 0)
  const redCards = playerStats.reduce((sum, player) => sum + (Number(player.redCards) || 0), 0)
  const hasPlayerStats = playerStats.length > 0
  const perMatch = (value: number) => total ? value / total : 0
  const format = (value: number) => value.toFixed(2).replace('.', ',')
  const score = (rate: number, reference: number, inverse = false) => Math.round(Math.max(0, Math.min(1, inverse ? 1 - rate / reference : rate / reference)) * 100)
  const data = [
    { metric: 'Visión de juego', value: hasPlayerStats ? score(perMatch(assists), 2) : null, description: `${assists} asistencias · ${format(perMatch(assists))} por partido`, reference: '100 puntos con 2 asistencias por partido' },
    { metric: 'Efectividad', value: score(perMatch(goals), 3), description: `${goals} goles · ${format(perMatch(goals))} por partido`, reference: '100 puntos con 3 goles por partido' },
    { metric: 'Defensa', value: score(perMatch(conceded), 3, true), description: `${conceded} goles recibidos · ${format(perMatch(conceded))} por partido`, reference: '100 puntos sin recibir goles; 0 con 3 o más por partido' },
    { metric: 'Táctica defensiva', value: hasPlayerStats ? score(perMatch(yellowCards + redCards * 2), 3, true) : null, description: `${yellowCards} amarillas · ${redCards} rojas`, reference: 'Cada roja vale 2 amarillas; menos tarjetas dan más puntos. 0 puntos con 3 puntos de tarjetas por partido' },
    { metric: 'Ofensiva', value: hasPlayerStats ? score(perMatch(goals + assists), 4) : null, description: `${format(perMatch(goals + assists))} goles y asistencias por partido`, reference: '100 puntos con 4 goles y asistencias por partido' },
  ]

  return (
    <section aria-labelledby="coach-performance-title" className="rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-deep)] p-5 text-emerald-100 sm:p-6">
      <div className="flex flex-col gap-1">
        <p className="text-xs font-bold uppercase tracking-widest text-amber-300">Perfil del entrenador</p>
        <h2 id="coach-performance-title" className="text-xl font-bold text-white">Rendimiento general</h2>
        <p className="text-sm leading-relaxed text-emerald-100">Todos sus equipos y temporadas · {total} {total === 1 ? 'partido registrado' : 'partidos registrados'}</p>
      </div>
      {total ? (
        <div className="mt-4 flex flex-col items-center gap-4 lg:flex-row lg:gap-8">
          {hasPlayerStats ? <ChartContainer config={chartConfig} className="aspect-square w-full max-w-sm shrink-0 [--chart-1:oklch(0.82_0.16_85)]" aria-label="Gráfico pentagonal del rendimiento del DT">
            <RadarChart data={data} outerRadius="57%" accessibilityLayer>
              <PolarGrid gridType="polygon" stroke="var(--pt-accent)" strokeOpacity={0.75} />
              <PolarAngleAxis dataKey="metric" tick={{ fill: 'var(--pt-text, #d1fae5)', fontSize: 12, fontWeight: 600 }} tickLine={false} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} tickCount={5} />
              <Radar dataKey="value" stroke="var(--color-value)" fill="var(--color-value)" fillOpacity={0.18} strokeWidth={2} />
            </RadarChart>
          </ChartContainer> : <p className="w-full max-w-sm shrink-0 text-sm leading-relaxed text-emerald-100">El pentágono necesita estadísticas de jugadores registradas para calcular asistencias y tarjetas.</p>}
          <dl className="flex w-full max-w-lg flex-col gap-3">
            {data.map(({ metric, value, description, reference }) => (
              <div key={metric} className="flex items-center justify-between gap-4 border-b border-[color:var(--pt-accent)] pb-3 last:border-0">
                <div><dt className="text-sm font-bold text-white">{metric}</dt><dd className="text-sm text-emerald-100">{value === null ? 'Sin estadísticas de jugadores registradas' : description}</dd><dd className="text-sm text-emerald-100">{reference}</dd></div>
                <dd className="shrink-0 font-mono text-lg font-bold text-amber-300">{value === null ? '—' : `${value}/100`}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : <p className="mt-5 text-sm leading-relaxed text-emerald-100">Todavía no hay partidos con resultado para los equipos de este DT.</p>}
      <p className="mt-4 text-sm leading-relaxed text-emerald-100">Las puntuaciones van de 0 a 100 y usan promedios por partido, con los límites indicados arriba. Se cuentan partidos jugados de ligas y resultados de copas; los penales no modifican el resultado. Las asistencias y tarjetas dependen de las estadísticas de jugadores cargadas y pueden estar incompletas.</p>
    </section>
  )
}

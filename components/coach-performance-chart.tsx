'use client'

import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart } from 'recharts'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'

export type CoachMatch = { goalsFor: number; goalsAgainst: number }

const chartConfig = {
  value: { label: 'Porcentaje', color: 'var(--chart-1)' },
} satisfies ChartConfig

export function CoachPerformanceChart({ matches }: { matches: CoachMatch[] }) {
  const total = matches.length
  const wins = matches.filter(({ goalsFor, goalsAgainst }) => goalsFor > goalsAgainst).length
  const draws = matches.filter(({ goalsFor, goalsAgainst }) => goalsFor === goalsAgainst).length
  const scoring = matches.filter(({ goalsFor }) => goalsFor > 0).length
  const cleanSheets = matches.filter(({ goalsAgainst }) => goalsAgainst === 0).length
  const percentage = (value: number) => total ? Math.round(value / total * 100) : 0
  const data = [
    { metric: 'Victorias', value: percentage(wins), description: 'Partidos ganados' },
    { metric: 'Goles', value: percentage(scoring), description: 'Partidos en los que marcó' },
    { metric: 'Arco en cero', value: percentage(cleanSheets), description: 'Partidos sin recibir goles' },
    { metric: 'Invicto', value: percentage(wins + draws), description: 'Partidos sin perder' },
    { metric: 'Puntos', value: total ? Math.round((wins * 3 + draws) / (total * 3) * 100) : 0, description: 'Puntos obtenidos sobre los posibles' },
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
          <ChartContainer config={chartConfig} className="aspect-square w-full max-w-sm shrink-0 [--chart-1:oklch(0.82_0.16_85)]" aria-label="Gráfico pentagonal del rendimiento del DT">
            <RadarChart data={data} outerRadius="67%" accessibilityLayer>
              <PolarGrid gridType="polygon" stroke="var(--pt-accent)" strokeOpacity={0.75} />
              <PolarAngleAxis dataKey="metric" tick={{ fill: 'var(--pt-text, #d1fae5)', fontSize: 12, fontWeight: 600 }} tickLine={false} />
              <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} tickCount={5} />
              <Radar dataKey="value" stroke="var(--color-value)" fill="var(--color-value)" fillOpacity={0.18} strokeWidth={2} />
            </RadarChart>
          </ChartContainer>
          <dl className="flex w-full max-w-lg flex-col gap-3">
            {data.map(({ metric, value, description }) => (
              <div key={metric} className="flex items-center justify-between gap-4 border-b border-[color:var(--pt-accent)] pb-3 last:border-0">
                <div><dt className="text-sm font-bold text-white">{metric}</dt><dd className="text-sm text-emerald-100">{description}</dd></div>
                <dd className="font-mono text-lg font-bold text-amber-300">{value}%</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : <p className="mt-5 text-sm leading-relaxed text-emerald-100">Todavía no hay partidos con resultado para los equipos de este DT.</p>}
      <p className="mt-4 text-xs leading-relaxed text-emerald-100">Se cuentan partidos jugados de ligas y resultados cargados en cuadros de copa. Los penales no modifican el resultado del partido.</p>
    </section>
  )
}

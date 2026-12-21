'use client'

import { useState } from 'react'
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart } from 'recharts'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'

type TeamSeasonStats = {
  played: number
  won: number
  drawn: number
  points: number
  gf: number
  ga: number
  gd: number
}

type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F'

const chartConfig = {
  value: { label: 'Puntuación', color: 'var(--chart-1)' },
} satisfies ChartConfig

function gradeForScore(score: number): Grade {
  if (score >= 90) return 'S'
  if (score >= 80) return 'A'
  if (score >= 70) return 'B'
  if (score >= 60) return 'C'
  if (score >= 50) return 'D'
  if (score >= 40) return 'E'
  return 'F'
}

function gradeColor(grade: Grade) {
  return `var(--grade-${grade.toLowerCase()})`
}

export function TeamSeasonHoverCard({ name, season, stats }: { name: string; season: string; stats: TeamSeasonStats }) {
  const [isHovered, setIsHovered] = useState(false)
  const [isFocused, setIsFocused] = useState(false)
  const isOpen = isHovered || isFocused
  const perMatch = (value: number) => stats.played ? value / stats.played : 0
  const score = (rate: number, reference: number, inverse = false) => Math.round(Math.max(0, Math.min(1, inverse ? 1 - rate / reference : rate / reference)) * 100)
  const data = [
    { metric: 'Victorias', axisMetric: 'Victorias', value: score(perMatch(stats.won) * 100, 100) },
    { metric: 'Puntos por partido', axisMetric: 'Puntos/part.', value: score(perMatch(stats.points), 3) },
    { metric: 'Diferencia de gol', axisMetric: 'Dif. gol', value: Math.round(Math.max(0, Math.min(1, (perMatch(stats.gd) + 3) / 6)) * 100) },
    { metric: 'Goles a favor', axisMetric: 'A favor', value: score(perMatch(stats.gf), 3) },
    { metric: 'Goles recibidos', axisMetric: 'En contra', value: score(perMatch(stats.ga), 3, true) },
  ]
  const finalScore = Math.round(data.reduce((sum, item) => sum + item.value, 0) / data.length)
  const finalGrade = gradeForScore(finalScore)
  const shortSeason = season.split('/').map((year) => year.slice(-2)).join('/')

  return (
    <span className="relative inline-flex align-middle" onMouseEnter={() => setIsHovered(true)} onMouseLeave={() => setIsHovered(false)}>
      <button type="button" aria-label={`Ver rendimiento de ${name} en la temporada ${season}`} aria-haspopup="true" onFocus={() => setIsFocused(true)} onBlur={() => setIsFocused(false)} className="rounded-sm text-left outline-none transition-colors hover:text-amber-200 focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[color:var(--pt-surface)]">
        {name}
      </button>
      <span className={`team-season-hover-popover ${isOpen ? 'visible opacity-100' : 'invisible opacity-0'} absolute bottom-full left-0 z-50 mb-2 w-[min(15rem,calc(100vw-2rem))] lg:bottom-auto lg:left-full lg:top-0 lg:mb-0 lg:ml-2 lg:translate-y-0 rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-deep)] p-2.5 text-emerald-100 shadow-2xl transition-opacity duration-150`} data-open={isOpen} role="region" aria-label={`Rendimiento de ${name}, temporada ${season}`}>
        {stats.played > 0 ? (
          <>
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-200">{shortSeason}</p>
              </div>
              <span className="shrink-0 rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] px-2 py-1 text-xs font-bold" style={{ color: gradeColor(finalGrade) }} aria-label={`Nota final ${finalGrade}, ${finalScore} de 100`}>
                Nota final · {finalGrade} · {finalScore}/100
              </span>
            </div>
            <ChartContainer config={chartConfig} className="mt-1 h-40 w-full [--chart-1:oklch(0.82_0.16_85)]" aria-label={`Estadísticas de ${name} en ${shortSeason}`}>
              <RadarChart data={data} outerRadius="62%" accessibilityLayer>
                <PolarGrid gridType="polygon" stroke="var(--pt-accent)" strokeOpacity={0.75} />
                <PolarAngleAxis
                  dataKey="axisMetric"
                  tickLine={false}
                  tick={(props) => {
                    const row = data.find((item) => item.axisMetric === props.payload.value)
                    if (!row) return null
                    const grade = gradeForScore(row.value)

                    return (
                      <g>
                        <text x={props.x} y={props.y} dy="-0.2em" textAnchor={props.textAnchor} fill="var(--pt-text, #d1fae5)" fontSize={10} fontWeight={600}>{row.axisMetric}</text>
                        <text x={props.x} y={props.y} dy="1.1em" textAnchor={props.textAnchor} fill={gradeColor(grade)} fontSize={11} fontWeight={700}>{grade}</text>
                      </g>
                    )
                  }}
                />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} tickCount={5} />
                <Radar dataKey="value" stroke="var(--color-value)" fill="var(--color-value)" fillOpacity={0.18} strokeWidth={2} />
              </RadarChart>
            </ChartContainer>
          </>
        ) : (
          <>
            <p className="text-[10px] font-bold uppercase tracking-widest text-emerald-200">{shortSeason}</p>
            <p className="mt-1 text-sm font-semibold text-white">Sin partidos registrados</p>
            <p className="text-xs leading-relaxed">La nota aparecerá cuando haya resultados.</p>
          </>
        )}
      </span>
    </span>
  )
}

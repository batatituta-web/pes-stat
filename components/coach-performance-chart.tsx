'use client'

import { useId, useRef, useState, type ReactNode } from 'react'
import { PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart } from 'recharts'
import { ChartContainer, type ChartConfig } from '@/components/ui/chart'

export type CoachMatch = { goalsFor: number; goalsAgainst: number }

const chartConfig = {
  value: { label: 'Puntuación', color: 'var(--chart-1)' },
} satisfies ChartConfig

type Grade = 'S' | 'A' | 'B' | 'C' | 'D' | 'E' | 'F'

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

type CoachPlayerStat = { assists: number; yellowCards: number; redCards: number }
export type PerformanceGroup = { team: string; season: string; tournament: string; tournamentLabel: string; matches: CoachMatch[]; playerStats: CoachPlayerStat[] }

export function CoachPerformanceChart({ name, kind, groups, seasons, badge }: { name: string; kind: 'coach' | 'team'; groups: PerformanceGroup[]; seasons: string[]; badge?: ReactNode }) {
  const id = useId()
  const [season, setSeason] = useState('')
  const [tournament, setTournament] = useState('')
  const [activeMetric, setActiveMetric] = useState<string | null>(null)
  const [tooltipPosition, setTooltipPosition] = useState({ x: 8, y: 8 })
  const chartRef = useRef<HTMLDivElement>(null)
  const seasonOptions = [...new Set(seasons.filter(Boolean))].sort((a, b) => b.localeCompare(a))
  const seasonGroups = season ? groups.filter((group) => group.season === season) : groups
  const tournaments = [...new Map(seasonGroups.map((group) => [group.tournament, group.tournamentLabel])).entries()].sort((a, b) => a[1].localeCompare(b[1]))
  const filtered = tournament ? seasonGroups.filter((group) => group.tournament === tournament) : seasonGroups
  const matches = filtered.flatMap((group) => group.matches)
  const total = matches.length
  const goals = matches.reduce((sum, match) => sum + match.goalsFor, 0)
  const conceded = matches.reduce((sum, match) => sum + match.goalsAgainst, 0)
  const wins = matches.filter((match) => match.goalsFor > match.goalsAgainst).length
  const draws = matches.filter((match) => match.goalsFor === match.goalsAgainst).length
  const points = wins * 3 + draws
  const goalDifference = goals - conceded
  const perMatch = (value: number) => total ? value / total : 0
  const format = (value: number) => value.toFixed(2).replace('.', ',')
  const score = (rate: number, reference: number, inverse = false) => Math.round(Math.max(0, Math.min(1, inverse ? 1 - rate / reference : rate / reference)) * 100)
  const goalDifferenceScore = Math.round(Math.max(0, Math.min(1, (perMatch(goalDifference) + 3) / 6)) * 100)
  const winRate = total ? (wins / total) * 100 : 0
  const data = [
    { metric: 'Victorias', axisMetric: 'Victorias', value: score(winRate, 100), description: `${wins} victorias · ${format(winRate)}% de los partidos`, reference: 'Nota máxima con 100 % de victorias' },
    { metric: 'Puntos por partido', axisMetric: 'Puntos/part.', value: score(perMatch(points), 3), description: `${points} puntos · ${format(perMatch(points))} por partido`, reference: 'Nota máxima con 3 puntos por partido' },
    { metric: 'Diferencia de gol', axisMetric: 'Dif. de gol', value: goalDifferenceScore, description: `${goalDifference > 0 ? '+' : ''}${format(perMatch(goalDifference))} por partido`, reference: 'La nota parte de diferencia neutra y se ajusta dentro del rango de −3 a +3 por partido' },
    { metric: 'Goles a favor', axisMetric: 'A favor', value: score(perMatch(goals), 3), description: `${goals} goles · ${format(perMatch(goals))} por partido`, reference: 'Nota máxima con 3 goles a favor por partido' },
    { metric: 'Goles recibidos', axisMetric: 'En contra', value: score(perMatch(conceded), 3, true), description: `${conceded} goles · ${format(perMatch(conceded))} por partido`, reference: 'Nota máxima sin goles recibidos; mínima con 3 o más por partido' },
  ]
  const finalScore = Math.round(data.reduce((sum, item) => sum + item.value, 0) / data.length)
  const finalGrade = gradeForScore(finalScore)
  const activeMetricData = data.find((item) => item.metric === activeMetric)
  const showMetricTooltip = (metric: string, target: SVGElement) => {
    setActiveMetric(metric)
    const bounds = chartRef.current?.getBoundingClientRect()
    if (!bounds) return

    const targetBounds = target.getBoundingClientRect()
    const targetX = targetBounds.left - bounds.left + targetBounds.width / 2
    const targetTop = targetBounds.top - bounds.top
    const tooltipWidth = Math.min(320, bounds.width * 0.9)
    const tooltipHeight = 140
    const x = Math.max(8, Math.min(targetX - tooltipWidth / 2, bounds.width - tooltipWidth - 8))
    const y = targetTop - tooltipHeight - 8

    setTooltipPosition({ x, y })
  }

  return (
    <section aria-labelledby={`${id}-title`} className="rounded-2xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-deep)] p-5 text-emerald-100 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-xs font-bold uppercase tracking-widest text-amber-300">{kind === 'coach' ? 'Perfil del entrenador' : 'Perfil del equipo'}</p>
          <h3 id={`${id}-title`} className="flex flex-wrap items-center gap-2 text-xl font-bold text-white">{kind === 'team' && badge && <span aria-hidden="true">{badge}</span>}{kind === 'coach' ? 'Rendimiento general' : name}{kind === 'coach' && total > 0 && <span aria-label={`Nota final del DT: ${finalScore} de 100, nivel ${finalGrade}; promedio de cinco indicadores`} className="inline-flex items-center rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] px-2 py-1 text-sm font-bold" style={{ color: gradeColor(finalGrade) }}>Nota DT · {finalGrade} · {finalScore}/100</span>}</h3>
          <p className="text-sm leading-relaxed text-emerald-100">{kind === 'coach' ? `${name} · ` : ''}{total} {total === 1 ? 'partido registrado' : 'partidos registrados'}</p>
        </div>
        <div className="flex flex-wrap gap-3">
          <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor={`${id}-season`}>Temporada
            <select id={`${id}-season`} value={season} onChange={(event) => { setSeason(event.target.value); setTournament('') }} className="rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] px-3 py-2 text-sm text-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
              <option value="">Todas las temporadas</option>
              {seasonOptions.map((option) => <option key={option} value={option}>{option}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm font-semibold" htmlFor={`${id}-tournament`}>Competición
            <select id={`${id}-tournament`} value={tournament} onChange={(event) => setTournament(event.target.value)} className="rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] px-3 py-2 text-sm text-emerald-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2">
              <option value="">Todas las competiciones</option>
              {tournaments.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
        </div>
      </div>
      {total ? (
        <div ref={chartRef} className="relative mt-4 flex w-full flex-col items-center">
          <div className="w-full max-w-sm">
            <ChartContainer config={chartConfig} className="h-80 w-full [--chart-1:oklch(0.82_0.16_85)]" aria-label={`Gráfico pentagonal del rendimiento de ${name}`}>
              <RadarChart data={data} outerRadius="80%" accessibilityLayer>
                <PolarGrid gridType="polygon" stroke="var(--pt-accent)" strokeOpacity={0.75} />
                <PolarAngleAxis
                  dataKey="axisMetric"
                  tickLine={false}
                  tick={(props) => {
                    const row = data.find((item) => item.axisMetric === props.payload.value)
                    if (!row) return null

                    const grade = gradeForScore(row.value)

                    return (
                      <g
                        role="group"
                        tabIndex={0}
                        aria-label={`${row.metric}: ${row.description}`}
                        onMouseEnter={(event) => showMetricTooltip(row.metric, event.currentTarget)}
                        onMouseLeave={() => setActiveMetric(null)}
                        onFocus={(event) => showMetricTooltip(row.metric, event.currentTarget)}
                        onBlur={() => setActiveMetric(null)}
                      >
                        <text x={props.x} y={props.y} dy="-0.2em" textAnchor={props.textAnchor} fill="var(--pt-text, #d1fae5)" fontSize={12} fontWeight={600}>{row.axisMetric}</text>
                        <text x={props.x} y={props.y} dy="1.1em" textAnchor={props.textAnchor} fill={gradeColor(grade)} filter={grade === 'S' ? 'drop-shadow(0 0 5px var(--grade-s))' : undefined} fontSize={14} fontWeight={700}>{grade}</text>
                      </g>
                    )
                  }}
                />
                <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} tickCount={5} />
                <Radar dataKey="value" stroke="var(--color-value)" fill="var(--color-value)" fillOpacity={0.18} strokeWidth={2} />
              </RadarChart>
            </ChartContainer>
          </div>
          {activeMetricData ? (
            <div role="tooltip" className="pointer-events-none absolute z-10 w-[min(90%,20rem)] rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-deep)] p-3 text-center shadow-lg" style={{ left: tooltipPosition.x, top: tooltipPosition.y }}>
              <p className="text-sm font-bold text-white">{activeMetricData.metric}</p>
              <p className="mt-1 text-sm leading-relaxed text-emerald-100">{activeMetricData.description}</p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-100">{activeMetricData.reference}</p>
            </div>
          ) : null}
          <p className="mt-3 text-center text-xs leading-relaxed text-emerald-100">Escala: S 90–100 · A 80–89 · B 70–79 · C 60–69 · D 50–59 · E 40–49 · F 0–39</p>
        </div>
      ) : <p className="mt-5 text-sm leading-relaxed text-emerald-100">No hay partidos con resultado para la temporada y competición seleccionadas.</p>}
    </section>
  )
}

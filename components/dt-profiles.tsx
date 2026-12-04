'use client'

import { useState } from 'react'
import { History, Trophy } from 'lucide-react'

const coaches = ['Wachimingo', 'Gaby_Gy', 'Sektor', 'Tapaia', 'VyteKing', 'Arieton', 'Angelios', 'Bot (NORMAL)', 'Bot (DIFICIL)']

export function DtProfiles() {
  const [coach, setCoach] = useState(coaches[0])
  const [activeSection, setActiveSection] = useState<'Palmarés' | 'Historial'>('Palmarés')

  return (
    <section aria-label="Perfiles DTs" className="mb-7">
      <h1 className="flex flex-wrap items-center gap-3 text-3xl font-black tracking-tight sm:text-4xl">
        <label htmlFor="coach-select">DT:</label>
        <select id="coach-select" value={coach} onChange={(event) => setCoach(event.target.value)} className="h-10 rounded-lg border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface-hover)] px-3 text-sm font-semibold text-emerald-100 outline-none transition-colors hover:bg-[color:var(--pt-border)] focus:ring-2 focus:ring-[color:var(--pt-line)]">
          {coaches.map((name) => <option key={name} value={name}>{name}</option>)}
        </select>
      </h1>
      {coach === 'Wachimingo' && (
        <div className="mt-6 flex flex-col items-start gap-6 sm:flex-row">
          <img src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/image-L5xTHrWz9XYncKG9K8t1GVGbMbtlDW.png" alt="Retrato de Wachimingo" className="aspect-square w-full max-w-64 rounded-xl object-cover" />
          <h2 className="text-xl font-bold">Equipos dirigidos:</h2>
        </div>
      )}
      <div className="mt-6 flex flex-col items-start gap-2">
        <div className="inline-flex rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-1">
          <button type="button" aria-current="page" className="rounded-lg bg-[color:var(--pt-border)] px-3 py-2 text-sm font-bold text-white">Equipos</button>
        </div>
        <nav aria-label="Secciones del perfil" className="inline-flex rounded-xl border border-[color:var(--pt-accent)] bg-[color:var(--pt-surface)] p-1">
          {(['Palmarés', 'Historial'] as const).map((section) => {
            const Icon = section === 'Palmarés' ? Trophy : History
            return (
              <button key={section} type="button" aria-pressed={activeSection === section} onClick={() => setActiveSection(section)} className={`flex items-center gap-1 rounded-lg px-3 py-2 text-sm font-bold transition-colors ${activeSection === section ? 'bg-[color:var(--pt-border)] text-white' : 'text-emerald-100 hover:bg-[color:var(--pt-surface-hover)]'}`}>
                <Icon className="size-4" aria-hidden="true" />{section}
              </button>
            )
          })}
        </nav>
      </div>
    </section>
  )
}

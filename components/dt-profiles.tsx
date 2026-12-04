'use client'

import { useState } from 'react'

const coaches = ['Wachimingo', 'Gaby_Gy', 'Sektor', 'Tapaia', 'VyteKing', 'Arieton', 'Angelios', 'Bot (NORMAL)', 'Bot (DIFICIL)']

export function DtProfiles() {
  const [coach, setCoach] = useState(coaches[0])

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
    </section>
  )
}

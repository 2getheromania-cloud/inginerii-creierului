'use client'
// Traseul unui cursant, în fișa lui: pașii în ordine, cu ziua lor și cu bifa.
//
// Calendarul propune, bifa confirmă. Un pas trecut de ziua lui și nebifat se
// vede roșu, cu câte zile are întârziere.

import { useMemo, useState } from 'react'
import {
  calculeazaTraseu, etichetaStare,
  type PasTraseu, type StareTraseu, type PasCalculat,
} from '@/lib/traseu'

const CULORI: Record<string, string> = {
  facut: 'bg-emerald-50 border-emerald-200',
  sarit: 'bg-gray-50 border-gray-200',
  intarziat: 'bg-rose-50 border-rose-200',
  scadent: 'bg-amber-50 border-amber-200',
  urmeaza: 'bg-white border-gray-100',
}

const ETICHETE: Record<string, string> = {
  facut: 'text-emerald-700',
  sarit: 'text-gray-400',
  intarziat: 'text-rose-600',
  scadent: 'text-amber-700',
  urmeaza: 'text-gray-400',
}

export default function TraseuCursant({
  userId,
  pasi,
  stariInitiale,
  appStartDate,
  numePersoane,
}: {
  userId: string
  pasi: PasTraseu[]
  stariInitiale: StareTraseu[]
  appStartDate: string | null
  numePersoane: Record<string, string>
}) {
  const [stari, setStari] = useState<StareTraseu[]>(stariInitiale)
  const [lucrez, setLucrez] = useState<string | null>(null)
  const [eroare, setEroare] = useState<string | null>(null)

  const traseu = useMemo(
    () => calculeazaTraseu(pasi, stari, appStartDate),
    [pasi, stari, appStartDate]
  )

  async function bifeaza(p: PasCalculat, stare: 'facut' | 'sarit') {
    setLucrez(p.pas.id)
    setEroare(null)
    try {
      const res = await fetch('/api/traseu', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ user_id: userId, pas_id: p.pas.id, stare }),
      })
      const data = await res.json()
      if (!res.ok) { setEroare(data.error ?? 'Nu s-a putut salva.'); return }
      setStari(prev => [...prev.filter(s => s.pas_id !== p.pas.id), data as StareTraseu])
    } catch {
      setEroare('Eroare de rețea.')
    } finally {
      setLucrez(null)
    }
  }

  async function scoateBifa(p: PasCalculat) {
    setLucrez(p.pas.id)
    setEroare(null)
    try {
      const res = await fetch(`/api/traseu?user_id=${userId}&pas_id=${p.pas.id}`, { method: 'DELETE' })
      if (!res.ok) { setEroare('Nu s-a putut scoate bifa.'); return }
      setStari(prev => prev.filter(s => s.pas_id !== p.pas.id))
    } catch {
      setEroare('Eroare de rețea.')
    } finally {
      setLucrez(null)
    }
  }

  if (!appStartDate) {
    return (
      <p className="text-sm text-gray-500">
        Traseul pornește după ce setați data de start a monitorizării, mai sus. Fără ea nu se pot socoti zilele.
      </p>
    )
  }

  return (
    <div className="space-y-2">
      {eroare && <p className="text-sm text-red-600">{eroare}</p>}
      {traseu.map(p => {
        const bifat = p.stare === 'facut' || p.stare === 'sarit'
        return (
          <div key={p.pas.id} className={`rounded-xl border px-4 py-3 ${CULORI[p.stare]}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-900">{p.pas.nume}</p>
                {p.pas.descriere && (
                  <p className="text-xs text-gray-500 mt-0.5">{p.pas.descriere}</p>
                )}
                <p className="text-xs mt-1">
                  <span className={ETICHETE[p.stare]}>{etichetaStare(p)}</span>
                  {p.scadent_la && <span className="text-gray-400"> · {p.scadent_la}</span>}
                  {p.pas.responsabil_id && numePersoane[p.pas.responsabil_id] && (
                    <span className="text-gray-400"> · {numePersoane[p.pas.responsabil_id]}</span>
                  )}
                  {bifat && p.facut_de && numePersoane[p.facut_de] && (
                    <span className="text-gray-400"> · bifat de {numePersoane[p.facut_de]}</span>
                  )}
                </p>
              </div>
              <div className="flex gap-2 flex-shrink-0">
                {bifat ? (
                  <button
                    onClick={() => scoateBifa(p)}
                    disabled={lucrez === p.pas.id}
                    className="text-xs py-1 px-3 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100"
                  >
                    Scoate bifa
                  </button>
                ) : (
                  <>
                    <button
                      onClick={() => bifeaza(p, 'facut')}
                      disabled={lucrez === p.pas.id}
                      className="text-xs py-1 px-3 rounded-lg bg-emerald-600 text-white hover:bg-emerald-700"
                    >
                      {lucrez === p.pas.id ? '…' : 'S-a făcut'}
                    </button>
                    <button
                      onClick={() => bifeaza(p, 'sarit')}
                      disabled={lucrez === p.pas.id}
                      className="text-xs py-1 px-3 rounded-lg border border-gray-200 text-gray-500 hover:bg-gray-100"
                    >
                      Nu se aplică
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

'use client'
// Editorul listei de pași. Salvează direct în tabel, prin Supabase, pentru că
// tabelul e deschis doar adminilor prin RLS.

import { useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import type { PasTraseu } from '@/lib/traseu'
import type { Persoana } from '@/components/tabla/types'
import { numePersoana } from '@/components/tabla/types'

// Linkurile se editează ca text: „Nume | https://..." pe fiecare rând.
function scrieLinkuri(l?: { text: string; url: string }[]): string {
  return (l ?? []).map(x => `${x.text} | ${x.url}`).join('\n')
}

function citesteLinkuri(text: string): { text: string; url: string }[] {
  return text
    .split('\n')
    .map(r => r.trim())
    .filter(Boolean)
    .map(r => {
      const i = r.lastIndexOf('|')
      if (i === -1) return { text: r, url: r }
      return { text: r.slice(0, i).trim(), url: r.slice(i + 1).trim() }
    })
    .filter(x => x.url)
}

function codDin(nume: string): string {
  return nume
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48) || `pas-${Date.now()}`
}

export default function TraseuEditor({
  pasiInitiali,
  echipa,
  fel,
}: {
  pasiInitiali: PasTraseu[]
  echipa: Persoana[]
  /** 'traseu' = pașii operaționali ai echipei; 'plan' = pașii din planul clientului. */
  fel: 'traseu' | 'plan'
}) {
  const estePlan = fel === 'plan'
  const supabase = useMemo(() => createClient(), [])
  const [pasi, setPasi] = useState<PasTraseu[]>(pasiInitiali)
  const [eroare, setEroare] = useState<string | null>(null)
  const [numeNou, setNumeNou] = useState('')

  async function salveaza(id: string, campuri: Partial<PasTraseu>) {
    setPasi(prev => prev.map(p => (p.id === id ? { ...p, ...campuri } : p)))
    const { error } = await supabase.from('traseu_pasi').update(campuri).eq('id', id)
    if (error) setEroare(error.message)
  }

  async function adauga() {
    const nume = numeNou.trim()
    if (!nume) return
    const ultim = pasi[pasi.length - 1]
    const { data, error } = await supabase
      .from('traseu_pasi')
      .insert({
        cod: codDin(nume),
        nume,
        zi_offset: ultim ? ultim.zi_offset : 0,
        pozitie: (ultim?.pozitie ?? 0) + 100,
        vizibil_cursant: estePlan,
      })
      .select()
      .single()
    if (error) { setEroare(error.message); return }
    setPasi(prev => [...prev, data as PasTraseu])
    setNumeNou('')
  }

  async function sterge(id: string) {
    if (!confirm('Ștergeți pasul? Dispare și din traseul tuturor cursanților.')) return
    setPasi(prev => prev.filter(p => p.id !== id))
    const { error } = await supabase.from('traseu_pasi').delete().eq('id', id)
    if (error) setEroare(error.message)
  }

  const sortati = [...pasi]
    .filter(p => !!p.vizibil_cursant === estePlan)
    .sort((a, b) => a.pozitie - b.pozitie)

  return (
    <div className="space-y-4">
      {eroare && <p className="text-sm text-red-600">{eroare}</p>}

      <div className="card space-y-3">
        {sortati.map(p => (
          <div key={p.id} className={`rounded-xl border px-4 py-3 space-y-2 ${p.activ ? 'border-gray-100' : 'border-gray-100 bg-gray-50 opacity-60'}`}>
            <div className="flex flex-wrap items-center gap-2">
              <input
                defaultValue={p.nume}
                onBlur={e => e.target.value.trim() && e.target.value !== p.nume && salveaza(p.id, { nume: e.target.value.trim() })}
                className="flex-1 min-w-[14rem] text-sm font-medium border border-gray-200 rounded-lg px-3 py-1.5"
              />
              <label className="text-xs text-gray-500 flex items-center gap-1">
                Ziua
                <input
                  type="number"
                  defaultValue={p.zi_offset}
                  onBlur={e => Number(e.target.value) !== p.zi_offset && salveaza(p.id, { zi_offset: Number(e.target.value) })}
                  className="w-20 text-sm border border-gray-200 rounded-lg px-2 py-1.5 tabular-nums"
                />
              </label>
              <select
                value={p.responsabil_id ?? ''}
                onChange={e => salveaza(p.id, { responsabil_id: e.target.value || null })}
                className="text-sm border border-gray-200 rounded-lg px-2 py-1.5"
              >
                <option value="">— fără responsabil —</option>
                {echipa.map(a => <option key={a.id} value={a.id}>{numePersoana(a)}</option>)}
              </select>
              <label className="text-xs text-gray-500 flex items-center gap-1">
                <input
                  type="checkbox"
                  checked={p.activ}
                  onChange={e => salveaza(p.id, { activ: e.target.checked })}
                  className="w-4 h-4 accent-brand-600"
                />
                activ
              </label>
              <label className="text-xs text-gray-500 flex items-center gap-1" title={estePlan ? 'Scoate pasul din planul clientului; trece în traseul echipei' : 'Trece pasul în planul clientului'}>
                <input
                  type="checkbox"
                  checked={!!p.vizibil_cursant}
                  onChange={e => salveaza(p.id, { vizibil_cursant: e.target.checked })}
                  className="w-4 h-4 accent-brand-600"
                />
                {estePlan ? 'în planul clientului' : 'mută în plan'}
              </label>
              <button onClick={() => sterge(p.id)} className="text-xs text-red-600 hover:underline">
                Șterge
              </button>
            </div>
            <input
              defaultValue={p.descriere}
              placeholder="Descriere scurtă (opțional)"
              onBlur={e => e.target.value !== p.descriere && salveaza(p.id, { descriere: e.target.value })}
              className="w-full text-xs text-gray-600 border border-gray-100 rounded-lg px-3 py-1.5"
            />
            {estePlan && p.vizibil_cursant && (
              <textarea
                defaultValue={scrieLinkuri(p.linkuri)}
                placeholder={'Linkuri, c\u00e2te unul pe r\u00e2nd:\nNumele linkului | https://...'}
                rows={Math.max(2, (p.linkuri?.length ?? 0) + 1)}
                onBlur={e => {
                  const noi = citesteLinkuri(e.target.value)
                  if (scrieLinkuri(noi) !== scrieLinkuri(p.linkuri)) salveaza(p.id, { linkuri: noi })
                }}
                className="w-full text-xs text-gray-600 border border-gray-100 rounded-lg px-3 py-1.5 font-mono"
              />
            )}
          </div>
        ))}

        {sortati.length === 0 && (
          <p className="text-sm text-gray-400">Niciun pas încă.</p>
        )}
      </div>

      <div className="card flex flex-wrap gap-2 items-center">
        <input
          value={numeNou}
          onChange={e => setNumeNou(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') adauga() }}
          placeholder={estePlan ? "Pas nou în planul clientului" : "Pas nou în traseu"}
          className="flex-1 min-w-[16rem] text-sm border border-gray-200 rounded-lg px-3 py-2"
        />
        <button onClick={adauga} className="btn-primary text-sm">Adaugă pas</button>
      </div>

      <p className="text-xs text-gray-400">
        Modificările se salvează singure, când ieșiți din câmp. Ordinea pașilor urmează ziua pe care le-o dați.
      </p>
    </div>
  )
}

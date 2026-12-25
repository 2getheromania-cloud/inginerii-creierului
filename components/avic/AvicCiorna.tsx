'use client'
import { useState } from 'react'

// Butonul „✨ Răspuns AVIC” din chatul cu un client (doar pentru admini).
// Asistentul Virtual IC citește conversația, dosarul clientului și biblioteca IC, verifică studiile
// și pune ciorna în caseta de scris. Nu trimite nimic singur.

interface Rezultat {
  ciorna: string
  deVerificat: boolean
  notaEchipa: string | null
  explicatie: string
  surse: { url: string; titlu: string }[]
  cost: number | null
}

export default function AvicCiorna({ conversationId, onCiorna }: { conversationId: string; onCiorna: (t: string) => void }) {
  const [deschis, setDeschis] = useState(false)
  const [indicatii, setIndicatii] = useState('')
  const [lucreaza, setLucreaza] = useState(false)
  const [eroare, setEroare] = useState('')
  const [rez, setRez] = useState<Rezultat | null>(null)

  async function cere(adanc: boolean) {
    setLucreaza(true); setEroare(''); setRez(null)
    try {
      const r = await fetch('/api/avic/raspuns', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationId, adanc, indicatii }),
      })
      const d = await r.json().catch(() => ({}))
      if (!r.ok) { setEroare(d.error || 'Asistentul nu a putut pregăti ciorna.'); return }
      setRez(d as Rezultat)
      onCiorna((d as Rezultat).ciorna)
    } catch {
      setEroare('Conexiunea s-a întrerupt. Încercați din nou.')
    } finally {
      setLucreaza(false)
    }
  }

  if (!deschis) {
    return (
      <div className="px-3 pt-2 bg-white border-t border-gray-100 flex-shrink-0">
        <button type="button" onClick={() => setDeschis(true)}
          className="h-8 px-3 rounded-full border border-teal-200 text-teal-800 text-sm hover:bg-teal-50 whitespace-nowrap"
          title="Asistentul Virtual IC pregătește răspunsul la ultimele mesaje ale clientului">✨ Răspuns AVIC</button>
      </div>
    )
  }

  return (
    <div className="mx-3 mb-2 rounded-xl border border-teal-200 bg-teal-50/70 p-3 text-sm space-y-2 flex-shrink-0 max-h-[45vh] overflow-y-auto">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-teal-900">✨ Asistent Virtual IC</span>
        <button type="button" onClick={() => { setDeschis(false); setRez(null); setEroare('') }} className="text-gray-400 hover:text-gray-700 text-lg leading-none px-1">×</button>
      </div>
      {!rez && !lucreaza && (
        <>
          <p className="text-gray-600">Pregătește răspunsul la ultimele mesaje ale clientului, din dosarul lui, biblioteca IC și studii. Ciorna apare în caseta de scris; o citiți, o editați și o trimiteți dumneavoastră.</p>
          <input value={indicatii} onChange={e => setIndicatii(e.target.value)} placeholder="Indicații (opțional): ex. „scurt”, „insistă pe somn”, „nu recomanda suplimente noi”"
            className="w-full rounded-lg border border-gray-200 px-3 py-1.5 text-sm bg-white" />
          <div className="flex gap-2">
            <button type="button" onClick={() => cere(false)} className="rounded-lg bg-teal-700 text-white px-3 py-1.5 hover:bg-teal-800">Pregătește răspunsul</button>
            <button type="button" onClick={() => cere(true)} className="rounded-lg bg-red-600 text-white px-3 py-1.5 text-xs hover:bg-red-700" title="Analiză aprofundată, pentru cazuri complicate">🔴 Caz greu</button>
          </div>
        </>
      )}
      {lucreaza && (
        <p className="text-gray-600 flex items-center gap-2"><span className="inline-block w-2 h-2 rounded-full bg-teal-600 animate-pulse" />Caută în dosar, în biblioteca IC și în studii… durează de obicei 30 de secunde – 2 minute.</p>
      )}
      {eroare && <p className="text-red-700">{eroare}</p>}
      {rez && (
        <div className="space-y-2">
          {rez.deVerificat && (
            <p className="rounded-lg bg-amber-100 text-amber-900 px-3 py-2">⚠️ <b>De verificat înainte de trimitere</b>{rez.notaEchipa ? `: ${rez.notaEchipa}` : ' (atinge analize, medicamente sau un simptom nou).'}</p>
          )}
          {!rez.deVerificat && rez.notaEchipa && <p className="text-gray-700"><b>Notă:</b> {rez.notaEchipa}</p>}
          <p className="text-gray-700">✓ Ciorna e în caseta de scris. Citiți-o și editați-o înainte să apăsați Trimite.</p>
          {rez.explicatie && <p className="text-gray-600 whitespace-pre-wrap">{rez.explicatie}</p>}
          {rez.surse.length > 0 && (
            <div className="text-xs text-gray-500">
              <div className="font-medium">Surse folosite</div>
              {rez.surse.map(s => s.url
                ? <a key={s.url + s.titlu} href={s.url} target="_blank" rel="noreferrer" className="block text-sky-700 hover:underline truncate">{s.titlu}</a>
                : <div key={s.titlu} className="truncate">{s.titlu}</div>)}
            </div>
          )}
          <div className="flex items-center gap-3 text-xs text-gray-500">
            <button type="button" onClick={() => onCiorna(rez.ciorna)} className="text-teal-800 underline">Pune din nou ciorna în casetă</button>
            <button type="button" onClick={() => setRez(null)} className="text-teal-800 underline">Altă variantă</button>
            {rez.cost != null && <span className="ml-auto">cost ≈ {rez.cost.toFixed(3)} $</span>}
          </div>
        </div>
      )}
    </div>
  )
}

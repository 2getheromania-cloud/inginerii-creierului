'use client'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import Markdown from './Markdown'
import {
  CULORI, pozitieIntre, numePersoana,
  type TCard, type TList, type TLabel, type TChecklistItem, type TComment, type TAttachment, type Persoana,
} from './types'

interface Props {
  card: TCard
  lists: TList[]
  labels: TLabel[]
  admini: Persoana[]
  userId: string
  boardId: string
  onClose: () => void
  onCardChange: (c: TCard) => void
  onCardDeleted: (id: string) => void
  onLabelsChange: (l: TLabel[]) => void
  onCountsChange: () => void
}

const MAX_FISIER = 50 * 1024 * 1024

function dataLocala(iso: string | null) {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const marime = (b: number | null) => !b ? '' : b < 1024 * 1024 ? `${(b / 1024).toFixed(0)} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`

export default function CardModal(p: Props) {
  const { card } = p
  const supabase = useMemo(() => createClient(), [])
  const [titlu, setTitlu] = useState(card.title)
  const [editDesc, setEditDesc] = useState(false)
  const [desc, setDesc] = useState(card.description)
  const [check, setCheck] = useState<TChecklistItem[]>([])
  const [coment, setComent] = useState<TComment[]>([])
  const [atas, setAtas] = useState<TAttachment[]>([])
  const [bodyComent, setBodyComent] = useState('')
  const [itemNou, setItemNou] = useState('')
  const [link, setLink] = useState({ nume: '', url: '' })
  const [panou, setPanou] = useState<null | 'etichete' | 'link'>(null)
  const [etichetaNoua, setEtichetaNoua] = useState({ name: '', color: 'green' })
  const [incarc, setIncarc] = useState(false)
  const [eroare, setEroare] = useState<string | null>(null)
  // Stegulețul de verificare: nota cu care se cere și răspunsul cu care se închide.
  const [notaVerif, setNotaVerif] = useState('')
  const [raspunsVerif, setRaspunsVerif] = useState('')
  const [panouVerif, setPanouVerif] = useState(false)

  const adminDupaId = useMemo(() => Object.fromEntries(p.admini.map(a => [a.id, a])), [p.admini])

  const incarcaDetalii = useCallback(async () => {
    const [a, b, c] = await Promise.all([
      supabase.from('tabla_checklist_items').select('*').eq('card_id', card.id).order('position'),
      supabase.from('tabla_comments').select('*').eq('card_id', card.id).order('created_at', { ascending: false }),
      supabase.from('tabla_attachments').select('*').eq('card_id', card.id).order('created_at', { ascending: false }),
    ])
    setCheck((a.data ?? []) as TChecklistItem[])
    setComent((b.data ?? []) as TComment[])
    setAtas((c.data ?? []) as TAttachment[])
  }, [supabase, card.id])

  useEffect(() => { incarcaDetalii() }, [incarcaDetalii])
  useEffect(() => { setTitlu(card.title); if (!editDesc) setDesc(card.description) }, [card.title, card.description, editDesc])
  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && !editDesc) p.onClose() }
    window.addEventListener('keydown', esc)
    return () => window.removeEventListener('keydown', esc)
  }, [editDesc, p])

  async function actualizeaza(campuri: Partial<TCard>) {
    p.onCardChange({ ...card, ...campuri })
    const { error } = await supabase.from('tabla_cards').update(campuri).eq('id', card.id)
    if (error) setEroare(error.message)
  }

  // ── stegulețul de verificare
  // Sarah și Ioana marchează interpretarea aici, în loc să o ducă direct la
  // client. Cardul intră în lista din /admin/verificari până primește răspuns.
  async function cereVerificare() {
    const nota = notaVerif.trim()
    setPanouVerif(false)
    setNotaVerif('')
    await actualizeaza({
      review_state: 'pending',
      review_note: nota,
      review_requested_by: p.userId,
      review_requested_at: new Date().toISOString(),
      review_reply: '',
      reviewed_by: null,
      reviewed_at: null,
    })
    // Emailul către administrator e separat: dacă pică, stegulețul rămâne pus.
    try {
      await fetch('/api/tabla/verificare', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cardId: card.id, titlu: card.title, nota }),
      })
    } catch {
      /* lista din aplicație rămâne sursa sigură */
    }
  }

  async function raspundeVerificare() {
    await actualizeaza({
      review_state: 'done',
      review_reply: raspunsVerif.trim(),
      reviewed_by: p.userId,
      reviewed_at: new Date().toISOString(),
    })
    setRaspunsVerif('')
    // anunță adminul care a cerut verificarea (email + push) și lasă răspunsul ca comentariu pe card
    await fetch('/api/tabla/verificare/inchis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cardId: card.id }) }).catch(() => {})
    p.onCountsChange()
  }

  async function retrageVerificare() {
    await actualizeaza({
      review_state: 'none',
      review_note: '',
      review_requested_by: null,
      review_requested_at: null,
    })
  }

  // ── checklist
  async function adaugaItem() {
    const t = itemNou.trim(); if (!t) return
    setItemNou('')
    const poz = pozitieIntre(check[check.length - 1]?.position ?? null, null)
    const { data, error } = await supabase.from('tabla_checklist_items').insert({ card_id: card.id, text: t, position: poz }).select().single()
    if (error) return setEroare(error.message)
    setCheck(prev => [...prev, data as TChecklistItem]); p.onCountsChange()
  }
  async function bifeaza(it: TChecklistItem) {
    setCheck(prev => prev.map(x => x.id === it.id ? { ...x, done: !x.done } : x))
    await supabase.from('tabla_checklist_items').update({ done: !it.done }).eq('id', it.id); p.onCountsChange()
  }
  async function stergeItem(id: string) {
    setCheck(prev => prev.filter(x => x.id !== id))
    await supabase.from('tabla_checklist_items').delete().eq('id', id); p.onCountsChange()
  }

  // ── comentarii
  async function adaugaComentariu() {
    const b = bodyComent.trim(); if (!b) return
    setBodyComent('')
    const { data, error } = await supabase.from('tabla_comments').insert({ card_id: card.id, author_id: p.userId, body: b }).select().single()
    if (error) return setEroare(error.message)
    setComent(prev => [data as TComment, ...prev]); p.onCountsChange()
  }
  async function stergeComentariu(id: string) {
    if (!confirm('Ștergeți comentariul?')) return
    setComent(prev => prev.filter(x => x.id !== id))
    await supabase.from('tabla_comments').delete().eq('id', id); p.onCountsChange()
  }

  // ── atașamente
  async function incarcaFisier(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    if (f.size > MAX_FISIER) return setEroare('Fișierul depășește 50 MB.')
    setIncarc(true); setEroare(null)
    try {
      const sigur = f.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const cale = `${card.id}/${Date.now()}_${sigur}`
      const up = await supabase.storage.from('tabla').upload(cale, f, { contentType: f.type || 'application/octet-stream' })
      if (up.error) return setEroare(up.error.message)
      const { data, error } = await supabase.from('tabla_attachments')
        .insert({ card_id: card.id, name: f.name, storage_path: cale, mime: f.type, bytes: f.size, created_by: p.userId }).select().single()
      if (error) return setEroare(error.message)
      setAtas(prev => [data as TAttachment, ...prev]); p.onCountsChange()
    } finally { setIncarc(false) }
  }
  async function adaugaLink() {
    const url = link.url.trim()
    if (!/^https?:\/\//i.test(url)) return setEroare('Linkul trebuie să înceapă cu https://')
    const { data, error } = await supabase.from('tabla_attachments')
      .insert({ card_id: card.id, name: link.nume.trim() || url, url, created_by: p.userId }).select().single()
    if (error) return setEroare(error.message)
    setAtas(prev => [data as TAttachment, ...prev]); setLink({ nume: '', url: '' }); setPanou(null); p.onCountsChange()
  }
  async function deschide(a: TAttachment) {
    if (a.storage_path) {
      // fereastra se deschide imediat (în clic), altfel browserele o blochează ca pop-up
      const w = window.open('about:blank', '_blank')
      const { data, error } = await supabase.storage.from('tabla').createSignedUrl(a.storage_path, 600)
      if (error || !data) { w?.close(); return setEroare(error?.message ?? 'Nu am putut deschide fișierul.') }
      if (w) { w.opener = null; w.location.href = data.signedUrl } else window.location.href = data.signedUrl
    } else if (a.url) window.open(a.url, '_blank', 'noopener')
  }
  async function stergeAtasament(a: TAttachment) {
    if (!confirm(`Ștergeți „${a.name}”? Fișierul se șterge definitiv.`)) return
    setAtas(prev => prev.filter(x => x.id !== a.id))
    if (a.storage_path) await supabase.storage.from('tabla').remove([a.storage_path])
    await supabase.from('tabla_attachments').delete().eq('id', a.id); p.onCountsChange()
  }

  // ── etichete
  function comutaEticheta(id: string) {
    const are = card.label_ids.includes(id)
    actualizeaza({ label_ids: are ? card.label_ids.filter(x => x !== id) : [...card.label_ids, id] })
  }
  async function creeazaEticheta() {
    const { data, error } = await supabase.from('tabla_labels')
      .insert({ board_id: p.boardId, name: etichetaNoua.name.trim(), color: etichetaNoua.color }).select().single()
    if (error) return setEroare(error.message)
    p.onLabelsChange([...p.labels, data as TLabel])
    setEtichetaNoua({ name: '', color: 'green' })
    comutaEticheta((data as TLabel).id)
  }

  async function arhiveaza() {
    await actualizeaza({ archived: true }); p.onClose()
  }
  async function sterge() {
    if (!confirm(`Ștergeți definitiv cardul „${card.title}”, cu tot ce conține? Nu se poate anula.`)) return
    const paths = atas.map(a => a.storage_path).filter(Boolean) as string[]
    if (paths.length) await supabase.storage.from('tabla').remove(paths)
    const { error } = await supabase.from('tabla_cards').delete().eq('id', card.id)
    if (error) return setEroare(error.message)
    p.onCardDeleted(card.id)
  }

  const gata = check.filter(c => c.done).length

  return (
    <div className="fixed inset-0 z-50 bg-black/50 overflow-y-auto" onMouseDown={e => { if (e.target === e.currentTarget && !editDesc) p.onClose() }}>
      <div className="max-w-3xl mx-auto my-6 sm:my-12 bg-gray-50 rounded-2xl shadow-xl">
        <div className="flex items-start gap-3 p-5 pb-2">
          <span className="text-xl pt-1">🗂</span>
          <div className="flex-1 min-w-0">
            <textarea
              value={titlu}
              onChange={e => setTitlu(e.target.value)}
              onBlur={() => { const t = titlu.trim(); if (t && t !== card.title) actualizeaza({ title: t }); else setTitlu(card.title) }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); (e.target as HTMLTextAreaElement).blur() } }}
              rows={1}
              className="w-full resize-none text-lg font-semibold text-gray-900 bg-transparent rounded px-1 -mx-1 focus:bg-white focus:ring-2 focus:ring-sky-400 border-0"
            />
            <p className="text-xs text-gray-500">
              în lista{' '}
              <select
                value={card.list_id}
                onChange={e => actualizeaza({ list_id: e.target.value, position: Date.now() })}
                className="text-xs border border-gray-200 rounded px-1 py-0.5 bg-white"
              >
                {p.lists.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
              </select>
            </p>
          </div>
          <a href={`/admin/tabla/${p.boardId}/client/${card.list_id}?card=${card.id}`} title="Chatul de lucru cu Asistentul Virtual IC pentru acest client" className="shrink-0 self-start mt-1 text-xs rounded-lg border border-teal-200 text-teal-800 px-2.5 py-1.5 hover:bg-teal-50 whitespace-nowrap">✨ Asistent Virtual IC</a>
          <button onClick={p.onClose} className="text-2xl leading-none text-gray-400 hover:text-gray-700 px-2">×</button>
        </div>

        {eroare && (
          <div className="mx-5 rounded-lg bg-rose-50 text-rose-700 text-sm px-3 py-2 flex gap-2">
            <span className="flex-1">{eroare}</span><button onClick={() => setEroare(null)}>×</button>
          </div>
        )}

        <div className="grid sm:grid-cols-[1fr_12rem] gap-5 p-5 pt-3">
          {/* coloana principală */}
          <div className="space-y-6 min-w-0">
            {/* etichete + termen */}
            <div className="flex flex-wrap gap-4">
              {card.label_ids.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 mb-1">Etichete</p>
                  <div className="flex flex-wrap gap-1">
                    {card.label_ids.map(id => p.labels.find(l => l.id === id)).filter(Boolean).map(l => (
                      <span key={l!.id} className={`text-xs px-2 py-1 rounded ${CULORI[l!.color]?.bg} ${CULORI[l!.color]?.text}`}>{l!.name || ' '}</span>
                    ))}
                  </div>
                </div>
              )}
              {card.due && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 mb-1">Termen</p>
                  <label className={`inline-flex items-center gap-2 text-sm px-2 py-1 rounded ${card.due_done ? 'bg-emerald-100 text-emerald-800' : new Date(card.due) < new Date() ? 'bg-rose-100 text-rose-800' : 'bg-white'}`}>
                    <input type="checkbox" checked={card.due_done} onChange={() => actualizeaza({ due_done: !card.due_done })} />
                    {new Date(card.due).toLocaleString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                  </label>
                </div>
              )}
              {card.assignee_id && (
                <div>
                  <p className="text-xs font-semibold text-gray-500 mb-1">Responsabil</p>
                  <span className="text-sm">{numePersoana(adminDupaId[card.assignee_id])}</span>
                </div>
              )}
            </div>

            {/* descriere */}
            <section>
              <div className="flex items-center gap-2 mb-2">
                <h3 className="font-semibold text-gray-800">≡ Descriere</h3>
                {!editDesc && <button onClick={() => setEditDesc(true)} className="ml-auto text-xs bg-gray-200 hover:bg-gray-300 rounded px-2 py-1">Editează</button>}
              </div>
              {editDesc ? (
                <div className="space-y-2">
                  <textarea
                    autoFocus
                    value={desc}
                    onChange={e => setDesc(e.target.value)}
                    rows={Math.min(24, Math.max(8, desc.split('\n').length + 2))}
                    className="w-full text-sm rounded-lg border border-gray-200 p-3 font-mono focus:ring-2 focus:ring-sky-400"
                    placeholder="Detalii, observații… (acceptă **bold**, liste cu -, linkuri)"
                  />
                  <div className="flex gap-2">
                    <button onClick={() => { actualizeaza({ description: desc }); setEditDesc(false) }} className="text-sm bg-sky-600 text-white rounded-lg px-3 py-1.5">Salvează</button>
                    <button onClick={() => { setDesc(card.description); setEditDesc(false) }} className="text-sm text-gray-500 px-2">Renunță</button>
                  </div>
                </div>
              ) : card.description ? (
                <div onDoubleClick={() => setEditDesc(true)} className="bg-white rounded-lg p-3 max-h-[28rem] overflow-y-auto">
                  <Markdown text={card.description} />
                </div>
              ) : (
                <button onClick={() => setEditDesc(true)} className="w-full text-left text-sm text-gray-500 bg-gray-200/70 hover:bg-gray-200 rounded-lg p-3">Adăugați o descriere…</button>
              )}
            </section>

            {/* atașamente */}
            {atas.length > 0 && (
              <section>
                <h3 className="font-semibold text-gray-800 mb-2">📎 Atașamente</h3>
                <ul className="space-y-1.5">
                  {atas.map(a => (
                    <li key={a.id} className="flex items-center gap-2 bg-white rounded-lg px-3 py-2 text-sm">
                      <span>{a.storage_path ? '📄' : '🔗'}</span>
                      <button onClick={() => deschide(a)} className="flex-1 min-w-0 text-left text-sky-700 hover:underline truncate">{a.name}</button>
                      <span className="text-xs text-gray-400 shrink-0">{marime(a.bytes)}</span>
                      <span className="text-xs text-gray-400 shrink-0 hidden sm:inline">{new Date(a.created_at).toLocaleDateString('ro-RO')}</span>
                      <button onClick={() => stergeAtasament(a)} className="text-gray-300 hover:text-rose-600 shrink-0" title="Șterge">✕</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* checklist */}
            {(check.length > 0 || itemNou !== '') && (
              <section>
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="font-semibold text-gray-800">☑ Checklist</h3>
                  <span className="text-xs text-gray-500">{gata}/{check.length}</span>
                </div>
                {check.length > 0 && (
                  <div className="h-1.5 rounded-full bg-gray-200 mb-2 overflow-hidden">
                    <div className={`h-full ${gata === check.length ? 'bg-emerald-500' : 'bg-sky-500'}`} style={{ width: `${(gata / check.length) * 100}%` }} />
                  </div>
                )}
                <ul className="space-y-1">
                  {check.map(it => (
                    <li key={it.id} className="group flex items-start gap-2 text-sm">
                      <input type="checkbox" checked={it.done} onChange={() => bifeaza(it)} className="mt-1" />
                      <span className={`flex-1 ${it.done ? 'line-through text-gray-400' : 'text-gray-800'}`}>{it.text}</span>
                      <button onClick={() => stergeItem(it.id)} className="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-rose-600">✕</button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <div className="flex gap-2">
              <input
                value={itemNou}
                onChange={e => setItemNou(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') adaugaItem() }}
                placeholder="+ Element nou de checklist"
                className="flex-1 text-sm rounded-lg border border-gray-200 px-3 py-1.5"
              />
              {itemNou && <button onClick={adaugaItem} className="text-sm bg-sky-600 text-white rounded-lg px-3">Adaugă</button>}
            </div>

            {/* comentarii */}
            <section>
              <h3 className="font-semibold text-gray-800 mb-2">💬 Comentarii</h3>
              <div className="flex gap-2 mb-3">
                <textarea
                  value={bodyComent}
                  onChange={e => setBodyComent(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) adaugaComentariu() }}
                  rows={2}
                  placeholder="Scrieți un comentariu…"
                  className="flex-1 text-sm rounded-lg border border-gray-200 px-3 py-2"
                />
                <button onClick={adaugaComentariu} disabled={!bodyComent.trim()} className="self-end text-sm bg-sky-600 disabled:opacity-40 text-white rounded-lg px-3 py-1.5">Trimite</button>
              </div>
              <ul className="space-y-3">
                {coment.map(c => (
                  <li key={c.id} className="text-sm">
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      <span className="font-semibold text-gray-700">{c.author_id ? numePersoana(adminDupaId[c.author_id]) || 'Admin' : 'Trello'}</span>
                      <span>{new Date(c.created_at).toLocaleString('ro-RO', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                      {c.author_id === p.userId && <button onClick={() => stergeComentariu(c.id)} className="ml-auto hover:text-rose-600">șterge</button>}
                    </div>
                    <div className="mt-1 bg-white rounded-lg px-3 py-2"><Markdown text={c.body} /></div>
                  </li>
                ))}
              </ul>
            </section>
          </div>

          {/* coloana de acțiuni */}
          <aside className="space-y-2 text-sm">
            <p className="text-xs font-semibold text-gray-500">Adaugă pe card</p>
            <button onClick={() => setPanou(panou === 'etichete' ? null : 'etichete')} className="w-full text-left bg-gray-200 hover:bg-gray-300 rounded-lg px-3 py-1.5">🏷 Etichete</button>
            {panou === 'etichete' && (
              <div className="bg-white rounded-lg p-2 space-y-1.5 shadow">
                {p.labels.map(l => (
                  <label key={l.id} className="flex items-center gap-2 cursor-pointer">
                    <input type="checkbox" checked={card.label_ids.includes(l.id)} onChange={() => comutaEticheta(l.id)} />
                    <span className={`flex-1 text-xs px-2 py-1 rounded ${CULORI[l.color]?.bg} ${CULORI[l.color]?.text}`}>{l.name || ' '}</span>
                  </label>
                ))}
                <div className="border-t pt-2 space-y-1">
                  <input value={etichetaNoua.name} onChange={e => setEtichetaNoua(s => ({ ...s, name: e.target.value }))} placeholder="Etichetă nouă" className="w-full text-xs border border-gray-200 rounded px-2 py-1" />
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(CULORI).map(([k, v]) => (
                      <button key={k} title={v.nume} onClick={() => setEtichetaNoua(s => ({ ...s, color: k }))}
                        className={`w-6 h-5 rounded ${v.bg} ${etichetaNoua.color === k ? 'ring-2 ring-offset-1 ring-gray-700' : ''}`} />
                    ))}
                  </div>
                  <button onClick={creeazaEticheta} className="w-full text-xs bg-sky-600 text-white rounded px-2 py-1">Creează</button>
                </div>
              </div>
            )}

            <label className="block bg-gray-200 hover:bg-gray-300 rounded-lg px-3 py-1.5 cursor-pointer">
              🕒 Termen
              <input
                type="datetime-local"
                value={dataLocala(card.due)}
                onChange={e => actualizeaza({ due: e.target.value ? new Date(e.target.value).toISOString() : null, due_done: false })}
                className="mt-1 w-full text-xs border border-gray-200 rounded px-1 py-0.5 bg-white"
              />
            </label>

            <label className="block bg-gray-200 rounded-lg px-3 py-1.5">
              👤 Responsabil
              <select
                value={card.assignee_id ?? ''}
                onChange={e => actualizeaza({ assignee_id: e.target.value || null })}
                className="mt-1 w-full text-xs border border-gray-200 rounded px-1 py-0.5 bg-white"
              >
                <option value="">— nimeni —</option>
                {p.admini.map(a => <option key={a.id} value={a.id}>{numePersoana(a)}</option>)}
              </select>
            </label>

            {/* stegulețul de verificare */}
            {card.review_state === 'none' && (
              <>
                <button
                  onClick={() => setPanouVerif(!panouVerif)}
                  className="w-full text-left bg-amber-100 hover:bg-amber-200 text-amber-900 rounded-lg px-3 py-1.5"
                >
                  🚩 Cere verificarea
                </button>
                {panouVerif && (
                  <div className="bg-white rounded-lg p-2 space-y-1.5 shadow">
                    <textarea
                      value={notaVerif}
                      onChange={e => setNotaVerif(e.target.value)}
                      rows={3}
                      placeholder="Ce ai interpretat și ce vrei confirmat (opțional)"
                      className="w-full text-xs border border-gray-200 rounded px-2 py-1"
                    />
                    <button onClick={cereVerificare} className="w-full text-xs bg-amber-600 text-white rounded px-2 py-1">
                      Trimite la verificare
                    </button>
                  </div>
                )}
              </>
            )}

            {card.review_state === 'pending' && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 space-y-2">
                <p className="text-xs font-semibold text-amber-900">🚩 Așteaptă verificare</p>
                <p className="text-[11px] text-amber-800">
                  Cerut de {numePersoana(p.admini.find(a => a.id === card.review_requested_by)) || 'cineva din echipă'}
                  {card.review_requested_at && ` · ${new Date(card.review_requested_at).toLocaleDateString('ro-RO')}`}
                </p>
                {card.review_note && (
                  <p className="text-xs text-amber-900 whitespace-pre-wrap bg-white/70 rounded px-2 py-1">{card.review_note}</p>
                )}
                <textarea
                  value={raspunsVerif}
                  onChange={e => setRaspunsVerif(e.target.value)}
                  rows={3}
                  placeholder="Răspunsul tău (opțional)"
                  className="w-full text-xs border border-amber-200 rounded px-2 py-1"
                />
                <button onClick={raspundeVerificare} className="w-full text-sm font-semibold bg-emerald-600 text-white rounded px-2 py-1.5 hover:bg-emerald-700">
                  {raspunsVerif.trim() ? '✓ Răspunde și marchează verificat' : '✓ Am verificat'}
                </button>
                <button onClick={retrageVerificare} className="w-full text-xs text-amber-800 hover:underline">
                  Retrage cererea
                </button>
              </div>
            )}

            {card.review_state === 'done' && (
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 space-y-2">
                <p className="text-xs font-semibold text-emerald-900">✓ Verificat</p>
                <p className="text-[11px] text-emerald-800">
                  {numePersoana(p.admini.find(a => a.id === card.reviewed_by)) || 'Administrator'}
                  {card.reviewed_at && ` · ${new Date(card.reviewed_at).toLocaleDateString('ro-RO')}`}
                </p>
                {card.review_reply && (
                  <p className="text-xs text-emerald-900 whitespace-pre-wrap bg-white/70 rounded px-2 py-1">{card.review_reply}</p>
                )}
                <button
                  onClick={() => { setPanouVerif(true); retrageVerificare() }}
                  className="w-full text-xs text-emerald-800 hover:underline"
                >
                  Cere din nou
                </button>
              </div>
            )}

            <label className={`block bg-gray-200 hover:bg-gray-300 rounded-lg px-3 py-1.5 cursor-pointer ${incarc ? 'opacity-50' : ''}`}>
              📎 {incarc ? 'Se încarcă…' : 'Încarcă fișier'}
              <input type="file" className="hidden" disabled={incarc} onChange={incarcaFisier} />
            </label>
            <button onClick={() => setPanou(panou === 'link' ? null : 'link')} className="w-full text-left bg-gray-200 hover:bg-gray-300 rounded-lg px-3 py-1.5">🔗 Adaugă link</button>
            {panou === 'link' && (
              <div className="bg-white rounded-lg p-2 space-y-1.5 shadow">
                <input value={link.url} onChange={e => setLink(s => ({ ...s, url: e.target.value }))} placeholder="https://…" className="w-full text-xs border border-gray-200 rounded px-2 py-1" />
                <input value={link.nume} onChange={e => setLink(s => ({ ...s, nume: e.target.value }))} placeholder="Nume (opțional)" className="w-full text-xs border border-gray-200 rounded px-2 py-1" />
                <button onClick={adaugaLink} className="w-full text-xs bg-sky-600 text-white rounded px-2 py-1">Adaugă</button>
              </div>
            )}

            <p className="text-xs font-semibold text-gray-500 pt-3">Acțiuni</p>
            {card.trello_url && <a href={card.trello_url} target="_blank" rel="noreferrer" className="block bg-gray-200 hover:bg-gray-300 rounded-lg px-3 py-1.5">↗ Originalul din Trello</a>}
            <button onClick={arhiveaza} className="w-full text-left bg-gray-200 hover:bg-gray-300 rounded-lg px-3 py-1.5">🗄 Arhivează</button>
            <button onClick={sterge} className="w-full text-left bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg px-3 py-1.5">🗑 Șterge definitiv</button>
            <p className="text-[11px] text-gray-400 pt-2">Creat {new Date(card.created_at).toLocaleDateString('ro-RO')} · modificat {new Date(card.updated_at).toLocaleDateString('ro-RO')}</p>
          </aside>
        </div>
      </div>
    </div>
  )
}

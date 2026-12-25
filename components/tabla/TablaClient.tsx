'use client'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { DragDropContext, Droppable, Draggable, type DropResult } from '@hello-pangea/dnd'
import { createClient } from '@/lib/supabase/client'
import CardModal from './CardModal'
import {
  CULORI, pozitieIntre, numePersoana,
  type TBoard, type TList, type TCard, type TLabel, type Persoana,
} from './types'

interface Props {
  board: TBoard
  boards: TBoard[]
  cursanti: Persoana[]
  admini: Persoana[]
  userId: string
  /** doar proprietarul contului vede linkul spre costurile asistentului */
  aratCost?: boolean
}

interface Numaratori { atas: number; coment: number; check: number; checkGata: number }

export default function TablaClient({ board, boards, cursanti, admini, userId, aratCost }: Props) {
  const supabase = useMemo(() => createClient(), [])
  const [lists, setLists] = useState<TList[]>([])
  const [cards, setCards] = useState<TCard[]>([])
  const [labels, setLabels] = useState<TLabel[]>([])
  const [numar, setNumar] = useState<Record<string, Numaratori>>({})
  const [incarcat, setIncarcat] = useState(false)
  const [eroare, setEroare] = useState<string | null>(null)
  const [cautare, setCautare] = useState('')
  const [aleMele, setAleMele] = useState(false)
  const [cardDeschis, setCardDeschis] = useState<string | null>(null)
  const [listaNoua, setListaNoua] = useState('')
  const [adaugInLista, setAdaugInLista] = useState<string | null>(null)
  const [titluNou, setTitluNou] = useState('')
  const [meniuLista, setMeniuLista] = useState<string | null>(null)
  const [redenumire, setRedenumire] = useState<{ id: string; nume: string } | null>(null)
  const trag = useRef(false)
  const [arhiva, setArhiva] = useState<null | { liste: (TList & { nr: number })[]; carduri: (TCard & { lista: string })[] }>(null)

  async function deschideArhiva() {
    const [l, c] = await Promise.all([
      supabase.from('tabla_lists').select('*').eq('board_id', board.id).eq('archived', true).order('name'),
      supabase.from('tabla_cards').select('*, tabla_lists!inner(board_id, name)').eq('tabla_lists.board_id', board.id).eq('archived', true).order('updated_at', { ascending: false }).limit(300),
    ])
    const liste = (l.data ?? []) as TList[]
    const nr: Record<string, number> = {}
    if (liste.length) {
      const { data } = await supabase.from('tabla_cards').select('list_id').in('list_id', liste.map(x => x.id)).eq('archived', false)
      for (const r of data ?? []) nr[r.list_id] = (nr[r.list_id] ?? 0) + 1
    }
    setArhiva({
      liste: liste.map(x => ({ ...x, nr: nr[x.id] ?? 0 })),
      carduri: (c.data ?? []).map(({ tabla_lists, ...rest }: Record<string, unknown>) => ({ ...(rest as unknown as TCard), lista: (tabla_lists as { name: string }).name })),
    })
  }
  async function restaureazaLista(id: string) {
    await salveaza(supabase.from('tabla_lists').update({ archived: false, position: pozitieIntre(lists[lists.length - 1]?.position ?? null, null) }).eq('id', id))
    setArhiva(a => a && { ...a, liste: a.liste.filter(x => x.id !== id) }); incarca()
  }
  async function restaureazaCard(id: string) {
    await salveaza(supabase.from('tabla_cards').update({ archived: false }).eq('id', id))
    setArhiva(a => a && { ...a, carduri: a.carduri.filter(x => x.id !== id) }); incarca()
  }

  const incarca = useCallback(async () => {
    const [l, c, lb] = await Promise.all([
      supabase.from('tabla_lists').select('*').eq('board_id', board.id).eq('archived', false).order('position'),
      supabase.from('tabla_cards').select('*, tabla_lists!inner(board_id, archived)').eq('tabla_lists.board_id', board.id).eq('tabla_lists.archived', false).eq('archived', false).order('position'),
      supabase.from('tabla_labels').select('*').eq('board_id', board.id),
    ])
    if (l.error || c.error) { setEroare((l.error ?? c.error)!.message); return }
    const carduri = (c.data ?? []).map(({ tabla_lists: _x, ...rest }: Record<string, unknown>) => rest) as unknown as TCard[]
    setLists((l.data ?? []) as TList[])
    setCards(carduri)
    setLabels((lb.data ?? []) as TLabel[])
    setIncarcat(true)

    if (!carduri.length) { setNumar({}); return }
    const peTabla = 'tabla_cards!inner(archived, tabla_lists!inner(board_id, archived))'
    const [a, k, ch] = await Promise.all(
      [`card_id, ${peTabla}`, `card_id, ${peTabla}`, `card_id, done, ${peTabla}`].map((sel, i) =>
        supabase.from(['tabla_attachments', 'tabla_comments', 'tabla_checklist_items'][i]).select(sel)
          .eq('tabla_cards.archived', false)
          .eq('tabla_cards.tabla_lists.board_id', board.id)
          .eq('tabla_cards.tabla_lists.archived', false)
      )
    ) as unknown as { data: { card_id: string; done?: boolean }[] | null }[]
    const n: Record<string, Numaratori> = {}
    const get = (id: string) => (n[id] ??= { atas: 0, coment: 0, check: 0, checkGata: 0 })
    for (const r of a.data ?? []) get(r.card_id).atas++
    for (const r of k.data ?? []) get(r.card_id).coment++
    for (const r of ch.data ?? []) { const x = get(r.card_id); x.check++; if (r.done) x.checkGata++ }
    setNumar(n)
  }, [supabase, board.id])

  useEffect(() => { incarca() }, [incarca])

  // Timp real: altcineva din echipă modifică tabla → reîncărcăm (cu pauză, ca să nu sară în timpul tragerii)
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null
    const programeaza = () => {
      if (t) clearTimeout(t)
      t = setTimeout(() => { if (!trag.current) incarca() }, 600)
    }
    const ch = supabase.channel(`tabla:${board.id}`)
    for (const tabel of ['tabla_lists', 'tabla_cards', 'tabla_checklist_items', 'tabla_comments', 'tabla_attachments']) {
      ch.on('postgres_changes', { event: '*', schema: 'public', table: tabel }, programeaza)
    }
    ch.subscribe()
    return () => { if (t) clearTimeout(t); supabase.removeChannel(ch) }
  }, [supabase, board.id, incarca])

  const cardsPeLista = useMemo(() => {
    const q = cautare.trim().toLowerCase()
    const m: Record<string, TCard[]> = {}
    for (const l of lists) m[l.id] = []
    for (const c of cards) {
      if (!m[c.list_id]) continue
      if (q && !c.title.toLowerCase().includes(q) && !c.description.toLowerCase().includes(q)) continue
      if (aleMele && c.assignee_id !== userId) continue
      m[c.list_id].push(c)
    }
    for (const k of Object.keys(m)) m[k].sort((a, b) => a.position - b.position)
    return m
  }, [lists, cards, cautare, aleMele, userId])

  const listeVizibile = useMemo(() => {
    const q = cautare.trim().toLowerCase()
    if (aleMele) return lists.filter(l => (cardsPeLista[l.id]?.length ?? 0) > 0)
    if (!q) return lists
    return lists.filter(l => l.name.toLowerCase().includes(q) || (cardsPeLista[l.id]?.length ?? 0) > 0)
  }, [lists, cardsPeLista, cautare, aleMele])

  async function salveaza<T>(p: PromiseLike<{ error: { message: string } | null } & T>) {
    const r = await p
    if (r.error) { setEroare(r.error.message); incarca() }
    return r
  }

  async function onDragEnd(r: DropResult) {
    trag.current = false
    const { source, destination, draggableId, type } = r
    if (!destination) return
    if (source.droppableId === destination.droppableId && source.index === destination.index) return

    if (type === 'LIST') {
      const ord = listeVizibile.filter(l => l.id !== draggableId)
      const poz = pozitieIntre(ord[destination.index - 1]?.position ?? null, ord[destination.index]?.position ?? null)
      setLists(prev => prev.map(l => l.id === draggableId ? { ...l, position: poz } : l).sort((a, b) => a.position - b.position))
      await salveaza(supabase.from('tabla_lists').update({ position: poz }).eq('id', draggableId))
      return
    }

    const dest = (cardsPeLista[destination.droppableId] ?? []).filter(c => c.id !== draggableId)
    const poz = pozitieIntre(dest[destination.index - 1]?.position ?? null, dest[destination.index]?.position ?? null)
    setCards(prev => prev.map(c => c.id === draggableId ? { ...c, list_id: destination.droppableId, position: poz } : c))
    await salveaza(supabase.from('tabla_cards').update({ list_id: destination.droppableId, position: poz }).eq('id', draggableId))
  }

  async function adaugaLista() {
    const nume = listaNoua.trim()
    if (!nume) return
    const poz = pozitieIntre(lists[lists.length - 1]?.position ?? null, null)
    setListaNoua('')
    const r = await salveaza(supabase.from('tabla_lists').insert({ board_id: board.id, name: nume, position: poz }).select().single())
    if (r.data) setLists(prev => [...prev, r.data as TList])
  }

  async function adaugaCard(listId: string) {
    const titlu = titluNou.trim()
    if (!titlu) { setAdaugInLista(null); return }
    const ult = cardsPeLista[listId]?.[cardsPeLista[listId].length - 1]
    const poz = pozitieIntre(ult?.position ?? null, null)
    setTitluNou('')
    const r = await salveaza(supabase.from('tabla_cards')
      .insert({ list_id: listId, title: titlu, position: poz, created_by: userId }).select().single())
    if (r.data) setCards(prev => [...prev, r.data as TCard])
  }

  async function actualizeazaLista(id: string, campuri: Partial<TList>) {
    setLists(prev => campuri.archived ? prev.filter(l => l.id !== id) : prev.map(l => l.id === id ? { ...l, ...campuri } : l))
    await salveaza(supabase.from('tabla_lists').update(campuri).eq('id', id))
  }

  const cursantDupaId = useMemo(() => Object.fromEntries(cursanti.map(c => [c.id, c])), [cursanti])
  const adminDupaId = useMemo(() => Object.fromEntries(admini.map(c => [c.id, c])), [admini])
  const labelDupaId = useMemo(() => Object.fromEntries(labels.map(l => [l.id, l])), [labels])
  // link direct la un card: /admin/tabla/<board>?card=<id> (din emailul „Verificat”)
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('card')
    if (id && cards.some(c => c.id === id)) {
      setCardDeschis(id)
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [cards])
  const cardCurent = cards.find(c => c.id === cardDeschis) ?? null

  return (
    <div className="flex flex-col flex-1 min-h-0">
      {/* bara de sus */}
      <div className="flex flex-wrap items-center gap-3 px-4 py-3 bg-white border-b border-gray-100">
        <h1 className="text-xl font-bold text-gray-900">{board.name}</h1>
        {boards.length > 1 && (
          <select
            value={board.id}
            onChange={e => { window.location.href = `/admin/tabla/${e.target.value}` }}
            className="text-sm border border-gray-200 rounded-lg px-2 py-1"
          >
            {boards.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        )}
        <input
          value={cautare}
          onChange={e => setCautare(e.target.value)}
          placeholder="Caută în carduri…"
          className="ml-auto w-full sm:w-64 text-sm border border-gray-200 rounded-lg px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-brand-400"
        />
        <span className="text-xs text-gray-400">{cards.length} carduri · {lists.length} liste</span>
        <button
          onClick={() => setAleMele(v => !v)}
          className={`text-sm rounded-lg px-3 py-1.5 border ${aleMele ? 'bg-sky-600 text-white border-sky-600' : 'border-gray-200 hover:bg-gray-50'}`}
          title="Arată doar cardurile la care sunteți responsabil"
        >👤 Ale mele</button>
        <button onClick={() => arhiva ? setArhiva(null) : deschideArhiva()} className="text-sm border border-gray-200 rounded-lg px-3 py-1.5 hover:bg-gray-50">🗄 Arhivă</button>
        <a href="/admin/tabla/ghid" className="text-sm border border-teal-200 text-teal-800 rounded-lg px-3 py-1.5 hover:bg-teal-50 whitespace-nowrap">❓ Ghid</a>
        {aratCost && <a href="/admin/avic-costuri" className="text-sm border border-gray-200 text-gray-700 rounded-lg px-3 py-1.5 hover:bg-gray-50 whitespace-nowrap">💲 Costuri AVIC</a>}
      </div>

      {eroare && (
        <div className="mx-4 mt-3 rounded-lg bg-rose-50 text-rose-700 text-sm px-3 py-2 flex gap-2">
          <span className="flex-1">{eroare}</span>
          <button onClick={() => setEroare(null)} className="font-bold">×</button>
        </div>
      )}

      {!incarcat ? (
        <p className="p-6 text-gray-400">Se încarcă tabla…</p>
      ) : (
        <DragDropContext onDragStart={() => { trag.current = true }} onDragEnd={onDragEnd}>
          <Droppable droppableId="tabla" direction="horizontal" type="LIST">
            {prov => (
              <div
                ref={prov.innerRef}
                {...prov.droppableProps}
                className="flex-1 min-h-0 flex items-start gap-3 overflow-x-auto p-4 bg-gradient-to-br from-sky-700 to-indigo-800"
              >
                {listeVizibile.map((l, idx) => {
                  const cursant = l.profile_id ? cursantDupaId[l.profile_id] : null
                  const carduri = cardsPeLista[l.id] ?? []
                  return (
                    <Draggable key={l.id} draggableId={l.id} index={idx} isDragDisabled={!!cautare || aleMele}>
                      {dp => (
                        <div
                          ref={dp.innerRef}
                          {...dp.draggableProps}
                          className="w-72 shrink-0 max-h-full flex flex-col rounded-xl bg-gray-100 shadow"
                        >
                          <div {...dp.dragHandleProps} className="px-3 pt-2.5 pb-1 flex items-start gap-2">
                            {redenumire?.id === l.id ? (
                              <input
                                autoFocus
                                value={redenumire.nume}
                                onChange={e => setRedenumire({ id: l.id, nume: e.target.value })}
                                onBlur={() => { if (redenumire.nume.trim()) actualizeazaLista(l.id, { name: redenumire.nume.trim() }); setRedenumire(null) }}
                                onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setRedenumire(null) }}
                                className="flex-1 text-sm font-semibold rounded px-1.5 py-0.5 border border-sky-400"
                              />
                            ) : (
                              <button onClick={() => setRedenumire({ id: l.id, nume: l.name })} className="flex-1 text-left text-sm font-semibold text-gray-800 break-words">
                                {l.name} <span className="text-gray-400 font-normal">· {carduri.length}</span>
                              </button>
                            )}
                            <a href={`/admin/tabla/${board.id}/client/${l.id}`} title="Chatul de lucru cu Asistentul Virtual IC pentru acest client" className="px-1.5 rounded hover:bg-teal-100 text-teal-700 text-sm">✨</a>
                            <div className="relative">
                              <button onClick={() => setMeniuLista(meniuLista === l.id ? null : l.id)} className="px-1.5 rounded hover:bg-gray-200 text-gray-500">⋯</button>
                              {meniuLista === l.id && (
                                <div className="absolute right-0 z-20 mt-1 w-64 rounded-lg bg-white shadow-lg border border-gray-100 p-3 space-y-3 text-sm">
                                  <label className="block">
                                    <span className="text-xs text-gray-500">Cursantul acestei liste</span>
                                    <select
                                      value={l.profile_id ?? ''}
                                      onChange={e => actualizeazaLista(l.id, { profile_id: e.target.value || null })}
                                      className="mt-1 w-full border border-gray-200 rounded px-2 py-1"
                                    >
                                      <option value="">— niciunul —</option>
                                      {cursanti.map(c => <option key={c.id} value={c.id}>{numePersoana(c)}</option>)}
                                    </select>
                                  </label>
                                  <button
                                    onClick={() => { if (confirm(`Arhivez lista „${l.name}”? Cardurile rămân în bază și pot fi recuperate.`)) actualizeazaLista(l.id, { archived: true }); setMeniuLista(null) }}
                                    className="w-full text-left text-rose-600 hover:underline"
                                  >Arhivează lista</button>
                                </div>
                              )}
                            </div>
                          </div>
                          {cursant && (
                            <div className="px-3 pb-1 text-xs">
                              <Link href={`/admin/cursant/${cursant.id}`} className="text-sky-700 hover:underline">👤 Fișa cursantului</Link>
                            </div>
                          )}

                          <Droppable droppableId={l.id} type="CARD">
                            {cp => (
                              <div ref={cp.innerRef} {...cp.droppableProps} className="flex-1 min-h-[8px] overflow-y-auto px-2 pb-1 space-y-2">
                                {carduri.map((c, i) => {
                                  const n = numar[c.id]
                                  const responsabil = c.assignee_id ? adminDupaId[c.assignee_id] : null
                                  const intarziat = c.due && !c.due_done && new Date(c.due) < new Date()
                                  return (
                                    <Draggable key={c.id} draggableId={c.id} index={i} isDragDisabled={!!cautare || aleMele}>
                                      {cd => (
                                        <div
                                          ref={cd.innerRef}
                                          {...cd.draggableProps}
                                          {...cd.dragHandleProps}
                                          onClick={() => setCardDeschis(c.id)}
                                          className="rounded-lg bg-white shadow-sm hover:ring-2 hover:ring-sky-400 px-3 py-2 cursor-pointer"
                                        >
                                          {c.label_ids.length > 0 && (
                                            <div className="flex flex-wrap gap-1 mb-1.5">
                                              {c.label_ids.map(id => labelDupaId[id]).filter(Boolean).map(lb => (
                                                <span key={lb!.id} className={`h-2 min-w-[2.5rem] rounded-full ${CULORI[lb!.color]?.bg ?? 'bg-gray-400'}`} title={lb!.name} />
                                              ))}
                                            </div>
                                          )}
                                          <p className="text-sm text-gray-800 break-words">{c.title}</p>
                                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                                            {c.review_state === 'pending' && (
                                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-semibold" title="Așteaptă verificare">
                                                🚩 de verificat
                                              </span>
                                            )}
                                            {c.due && (
                                              <span className={`px-1.5 py-0.5 rounded ${c.due_done ? 'bg-emerald-100 text-emerald-700' : intarziat ? 'bg-rose-100 text-rose-700' : 'bg-gray-100'}`}>
                                                🕒 {new Date(c.due).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}
                                              </span>
                                            )}
                                            {c.description && <span title="Are descriere">≡</span>}
                                            {n?.coment ? <span>💬 {n.coment}</span> : null}
                                            {n?.atas ? <span>📎 {n.atas}</span> : null}
                                            {n?.check ? <span className={n.check === n.checkGata ? 'text-emerald-600' : ''}>☑ {n.checkGata}/{n.check}</span> : null}
                                            {responsabil && (
                                              <span className="ml-auto w-5 h-5 rounded-full bg-sky-600 text-white grid place-items-center text-[10px] font-bold" title={numePersoana(responsabil)}>
                                                {numePersoana(responsabil).slice(0, 1).toUpperCase()}
                                              </span>
                                            )}
                                          </div>
                                        </div>
                                      )}
                                    </Draggable>
                                  )
                                })}
                                {cp.placeholder}
                              </div>
                            )}
                          </Droppable>

                          <div className="p-2">
                            {adaugInLista === l.id ? (
                              <div className="space-y-2">
                                <textarea
                                  autoFocus
                                  value={titluNou}
                                  onChange={e => setTitluNou(e.target.value)}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); adaugaCard(l.id) }
                                    if (e.key === 'Escape') { setAdaugInLista(null); setTitluNou('') }
                                  }}
                                  placeholder="Titlul cardului…"
                                  rows={2}
                                  className="w-full text-sm rounded-lg border-0 shadow-sm px-3 py-2 focus:ring-2 focus:ring-sky-400"
                                />
                                <div className="flex gap-2">
                                  <button onClick={() => adaugaCard(l.id)} className="text-sm bg-sky-600 text-white rounded-lg px-3 py-1.5">Adaugă card</button>
                                  <button onClick={() => { setAdaugInLista(null); setTitluNou('') }} className="text-sm text-gray-500 px-2">Renunță</button>
                                </div>
                              </div>
                            ) : (
                              <button onClick={() => { setAdaugInLista(l.id); setTitluNou('') }} className="w-full text-left text-sm text-gray-500 hover:bg-gray-200 rounded-lg px-2 py-1.5">
                                + Adaugă un card
                              </button>
                            )}
                          </div>
                        </div>
                      )}
                    </Draggable>
                  )
                })}
                {prov.placeholder}

                <div className="w-72 shrink-0 rounded-xl bg-white/20 p-2">
                  <input
                    value={listaNoua}
                    onChange={e => setListaNoua(e.target.value)}
                    onKeyDown={e => { if (e.key === 'Enter') adaugaLista() }}
                    placeholder="+ Adaugă o listă (ex.: numele cursantului)"
                    className="w-full text-sm rounded-lg px-3 py-2 bg-white/90 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-sky-300"
                  />
                </div>
              </div>
            )}
          </Droppable>
        </DragDropContext>
      )}

      {arhiva && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onMouseDown={e => { if (e.target === e.currentTarget) setArhiva(null) }}>
          <div className="w-full max-w-md h-full overflow-y-auto bg-white shadow-xl p-4 space-y-5">
            <div className="flex items-center">
              <h2 className="text-lg font-bold">Arhivă</h2>
              <button onClick={() => setArhiva(null)} className="ml-auto text-2xl text-gray-400">×</button>
            </div>
            <section>
              <h3 className="text-sm font-semibold text-gray-600 mb-2">Liste arhivate ({arhiva.liste.length})</h3>
              <ul className="space-y-1">
                {arhiva.liste.map(l => (
                  <li key={l.id} className="flex items-center gap-2 text-sm bg-gray-50 rounded-lg px-3 py-2">
                    <span className="flex-1">{l.name} <span className="text-gray-400">· {l.nr} carduri</span></span>
                    <button onClick={() => restaureazaLista(l.id)} className="text-sky-700 hover:underline text-xs">Readu pe tablă</button>
                  </li>
                ))}
              </ul>
            </section>
            <section>
              <h3 className="text-sm font-semibold text-gray-600 mb-2">Carduri arhivate ({arhiva.carduri.length})</h3>
              <ul className="space-y-1">
                {arhiva.carduri.map(c => (
                  <li key={c.id} className="flex items-center gap-2 text-sm bg-gray-50 rounded-lg px-3 py-2">
                    <span className="flex-1 min-w-0"><span className="block truncate">{c.title}</span><span className="text-xs text-gray-400">{c.lista}</span></span>
                    <button onClick={() => restaureazaCard(c.id)} className="text-sky-700 hover:underline text-xs shrink-0">Restaurează</button>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}

      {cardCurent && (
        <CardModal
          card={cardCurent}
          lists={lists}
          labels={labels}
          admini={admini}
          userId={userId}
          boardId={board.id}
          onClose={() => setCardDeschis(null)}
          onCardChange={(c) => setCards(prev => c.archived ? prev.filter(x => x.id !== c.id) : prev.map(x => x.id === c.id ? c : x))}
          onCardDeleted={(id) => { setCards(prev => prev.filter(x => x.id !== id)); setCardDeschis(null) }}
          onLabelsChange={setLabels}
          onCountsChange={incarca}
        />
      )}
    </div>
  )
}

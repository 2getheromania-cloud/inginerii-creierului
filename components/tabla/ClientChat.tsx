'use client'
import Link from 'next/link'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import Markdown from './Markdown'

// Chatul de lucru cu Asistentul Virtual IC (Claude, prin API) pentru un client din Tabla.
// Conversațiile se păstrează și le vede toată echipa; asistentul propune, omul adaugă.

interface Chat { id: string; title: string; created_by: string | null; updated_at: string }
interface Propunere { tip: 'comentariu' | 'checklist' | 'document' | 'raspuns'; cardId?: string | null; text?: string; elemente?: string[]; titlu?: string; aplicat?: boolean; deVerificat?: boolean; notaEchipa?: string }
interface Mesaj { id: string; chat_id: string; role: 'user' | 'assistant'; content: string; author_id: string | null; propuneri: Propunere[]; surse: { url: string; titlu: string }[]; created_at: string; model?: string | null; cost_usd?: number | null }

interface Props {
  boardId: string
  lista: { id: string; name: string; legat: boolean }
  chats: Chat[]
  carduri: { id: string; title: string }[]
  echipa: { id: string; nume: string }[]
  userId: string
  cardInitial: string | null
  chatInitial: string | null
  /** costul răspunsurilor îl vede doar proprietarul contului */
  aratCost?: boolean
}

const SUGESTII = [
  'Rezumă situația clientului: ce s-a făcut, ce urmează, ce întârzie.',
  'Citește ultimele analize atașate și spune-mi ce valori ies din intervalul de referință.',
  'Ce arată rapoartele zilnice din ultimele 2 săptămâni? Ce s-a schimbat?',
  'Pregătește-mi ședința de săptămâna aceasta: întrebări și puncte de discutat.',
  'Scrie un document cu planul pentru luna următoare, pe care să-l pot salva pe card.',
]

// ── Markdown → HTML simplu, pentru descărcarea în Word (.doc deschis de Word ca document)
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const inl = (s: string) => esc(s).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/\*([^*\s][^*]*)\*/g, '<i>$1</i>').replace(/_([^_\s][^_]*)_/g, '<i>$1</i>')
function mdLaHtml(md: string) {
  const out: string[] = []
  let lista: 'ul' | 'ol' | null = null
  let tabel: string[][] | null = null
  const inchide = () => {
    if (lista) { out.push(`</${lista}>`); lista = null }
    if (tabel) {
      const [cap, ...rest] = tabel
      out.push('<table border="1" cellpadding="6" style="border-collapse:collapse">' +
        `<tr>${cap.map(c => `<th>${inl(c)}</th>`).join('')}</tr>` +
        rest.map(r => `<tr>${r.map(c => `<td>${inl(c)}</td>`).join('')}</tr>`).join('') + '</table>')
      tabel = null
    }
  }
  for (const l of md.replace(/\r\n/g, '\n').split('\n')) {
    const t = l.trim()
    if (/^\|.*\|$/.test(t)) {
      if (/^\|[\s:|-]+\|$/.test(t)) continue
      if (lista) { out.push(`</${lista}>`); lista = null }
      tabel = tabel ?? []
      tabel.push(t.slice(1, -1).split('|').map(c => c.trim()))
      continue
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(t)
    const ul = /^[-*]\s+(.*)$/.exec(t)
    const ol = /^\d+[.)]\s+(.*)$/.exec(t)
    if (h) { inchide(); out.push(`<h${h[1].length}>${inl(h[2])}</h${h[1].length}>`) }
    else if (ul || ol) {
      const tip = ul ? 'ul' : 'ol'
      if (tabel) inchide()
      if (lista !== tip) { if (lista) out.push(`</${lista}>`); out.push(`<${tip}>`); lista = tip }
      out.push(`<li>${inl((ul ?? ol)![1])}</li>`)
    } else if (!t) inchide()
    else { inchide(); out.push(`<p>${inl(t)}</p>`) }
  }
  inchide()
  return out.join('\n')
}
export function descarcaWord(titlu: string, md: string) {
  const html = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word"><head><meta charset="utf-8"><title>${esc(titlu)}</title>
<style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}h1{font-size:18pt;color:#0f5f73}h2{font-size:14pt;color:#0f5f73}h3{font-size:12pt}th{background:#eef6f8}</style></head><body>${mdLaHtml(md)}</body></html>`
  const blob = new Blob(['\ufeff', html], { type: 'application/msword' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${titlu.replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || 'document'}.doc`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 2000)
}

export default function ClientChat(p: Props) {
  const supabase = useMemo(() => createClient(), [])
  const [chats, setChats] = useState<Chat[]>(p.chats)
  const [chatId, setChatId] = useState<string | null>(p.chatInitial && p.chats.some(c => c.id === p.chatInitial) ? p.chatInitial : null)
  const [mesaje, setMesaje] = useState<Mesaj[]>([])
  const [text, setText] = useState('')
  const [lucreaza, setLucreaza] = useState(false)
  const [eroare, setEroare] = useState('')
  const [focus, setFocus] = useState<string | null>(p.cardInitial && p.carduri.some(c => c.id === p.cardInitial) ? p.cardInitial : null)
  const [tinte, setTinte] = useState<Record<string, string>>({})
  const [arataLista, setArataLista] = useState(false)
  const jos = useRef<HTMLDivElement>(null)
  const nume = (id: string | null) => p.echipa.find(e => e.id === id)?.nume ?? 'cineva din echipă'
  const titluCard = (id: string | null | undefined) => p.carduri.find(c => c.id === id)?.title ?? ''

  const incarcaMesaje = useCallback(async (id: string) => {
    const { data } = await supabase.from('tabla_chat_messages').select('*').eq('chat_id', id).order('created_at')
    setMesaje((data ?? []) as Mesaj[])
  }, [supabase])
  const incarcaChats = useCallback(async () => {
    const { data } = await supabase.from('tabla_chats').select('id, title, created_by, updated_at').eq('list_id', p.lista.id).order('updated_at', { ascending: false }).limit(100)
    setChats((data ?? []) as Chat[])
  }, [supabase, p.lista.id])

  useEffect(() => { if (chatId) incarcaMesaje(chatId); else setMesaje([]) }, [chatId, incarcaMesaje])
  useEffect(() => { jos.current?.scrollIntoView({ behavior: 'smooth' }) }, [mesaje.length, lucreaza])

  // colegii văd în timp real ce se scrie în aceeași conversație
  useEffect(() => {
    if (!chatId) return
    const ch = supabase.channel(`tabla-chat:${chatId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tabla_chat_messages', filter: `chat_id=eq.${chatId}` }, () => incarcaMesaje(chatId))
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [supabase, chatId, incarcaMesaje])

  async function trimite(intrebare?: string, adanc = false) {
    const q = (intrebare ?? text).trim()
    if (!q || lucreaza) return
    setText(''); setEroare(''); setLucreaza(true)
    const temp: Mesaj = { id: `tmp-${Date.now()}`, chat_id: chatId ?? '', role: 'user', content: q, author_id: p.userId, propuneri: [], surse: adanc ? [{ url: '', titlu: 'adanc' }] : [], created_at: new Date().toISOString() }
    setMesaje(prev => [...prev, temp])
    try {
      const r = await fetch('/api/tabla/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listId: p.lista.id, chatId, text: q, cardId: focus, adanc }),
      })
      const d = await r.json().catch(() => ({}))
      if (d.chatId && d.chatId !== chatId) {
        setChatId(d.chatId)
        window.history.replaceState(null, '', `?chat=${d.chatId}`)
        incarcaChats()
      } else if (d.chatId) await incarcaMesaje(d.chatId)
      if (!r.ok) setEroare(d.error || 'Asistentul nu a putut răspunde.')
    } catch {
      setEroare('Conexiunea s-a întrerupt. Răspunsul poate apărea totuși peste puțin timp, dacă asistentul a terminat.')
    } finally {
      setLucreaza(false)
    }
  }

  async function aplica(m: Mesaj, i: number) {
    setEroare('')
    const r = await fetch('/api/tabla/chat/aplica', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mesajId: m.id, index: i, cardId: tinte[`${m.id}:${i}`] ?? m.propuneri[i].cardId ?? focus }),
    })
    const d = await r.json().catch(() => ({}))
    if (!r.ok) return setEroare(d.error || 'Nu s-a putut adăuga.')
    setMesaje(prev => prev.map(x => x.id === m.id ? { ...x, propuneri: d.propuneri } : x))
  }

  const conversatieNoua = () => { setChatId(null); setMesaje([]); setEroare(''); window.history.replaceState(null, '', '?'); setArataLista(false) }

  return (
    <div className="flex-1 flex min-h-0">
      {/* conversațiile clientului */}
      <aside className={`${arataLista ? 'flex' : 'hidden'} md:flex flex-col w-full md:w-72 shrink-0 border-r border-gray-200 bg-white min-h-0`}>
        <div className="p-3 border-b border-gray-100 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <Link href={`/admin/tabla/${p.boardId}`} className="text-xs text-sky-700 hover:underline">← Înapoi la Tabla</Link>
            <Link href="/admin/tabla/ghid#asistent" className="text-xs text-teal-700 hover:underline">❓ Cum îl folosesc</Link>
          </div>
          <div className="font-semibold text-gray-800 break-words">✨ {p.lista.name}</div>
          <button onClick={conversatieNoua} className="w-full rounded-lg bg-teal-700 text-white text-sm py-2 hover:bg-teal-800">+ Conversație nouă</button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {chats.length === 0 && <p className="text-xs text-gray-400 p-2">Nicio conversație încă.</p>}
          {chats.map(c => (
            <button key={c.id} onClick={() => { setChatId(c.id); window.history.replaceState(null, '', `?chat=${c.id}`); setArataLista(false) }}
              className={`w-full text-left rounded-lg px-3 py-2 text-sm ${c.id === chatId ? 'bg-teal-50 text-teal-900' : 'hover:bg-gray-50 text-gray-700'}`}>
              <div className="line-clamp-2">{c.title}</div>
              <div className="text-[11px] text-gray-400 mt-0.5">{nume(c.created_by)} · {new Date(c.updated_at).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}</div>
            </button>
          ))}
        </div>
      </aside>

      {/* conversația */}
      <section className={`${arataLista ? 'hidden md:flex' : 'flex'} flex-1 flex-col min-w-0 min-h-0`}>
        <div className="md:hidden flex items-center gap-2 px-3 py-2 border-b border-gray-200 bg-white text-sm">
          <button onClick={() => setArataLista(true)} className="text-sky-700">☰ Conversații</button>
          <span className="flex-1 truncate font-medium text-gray-700">✨ {p.lista.name}</span>
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
            {mesaje.length === 0 && !lucreaza && (
              <div className="space-y-4">
                <div className="rounded-xl bg-white border border-gray-200 p-4 text-sm text-gray-700 space-y-2">
                  <p className="font-semibold text-gray-900">Chatul de lucru pentru {p.lista.name}</p>
                  <p>Asistentul Virtual IC vede toate cardurile acestui client, comentariile, checklist-urile{p.lista.legat ? ', profilul din aplicație, rapoartele zilnice din ultimele 30 de zile, mesajele clientului din aplicație (private și din Comunitate), fișele completate și documentele lui' : ''}. Poate citi analizele atașate (PDF și poze), căuta pe internet și scrie documente.</p>
                  <p><a href="/admin/tabla/ghid" className="text-teal-700 underline">Citiți ghidul echipei</a> înainte de prima folosire.</p>
                  <p className="text-gray-500">Nu adaugă nimic singur în Tabla: propune, iar dumneavoastră apăsați „Adaugă”. Conversațiile rămân salvate și le vede toată echipa.</p>
                  {!p.lista.legat && <p className="text-amber-700">Lista nu e legată de contul din aplicație al clientului (meniul ⋯ al listei → „Cursantul acestei liste”), deci asistentul nu vede rapoartele zilnice, mesajele și documentele clientului.</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {SUGESTII.map(s => (
                    <button key={s} onClick={() => trimite(s)} className="text-left text-sm rounded-full border border-teal-200 bg-white px-3 py-1.5 text-teal-800 hover:bg-teal-50">{s}</button>
                  ))}
                </div>
              </div>
            )}

            {mesaje.map(m => (
              <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : ''}>
                {m.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-teal-700 text-white px-4 py-2.5 text-sm whitespace-pre-wrap">
                    {(m.author_id !== p.userId || m.surse?.some(x => x.titlu === 'adanc')) && (
                      <div className="text-[11px] text-teal-100 mb-0.5">{m.author_id !== p.userId ? nume(m.author_id) : ''}{m.surse?.some(x => x.titlu === 'adanc') ? `${m.author_id !== p.userId ? ' · ' : ''}🔴 analiză aprofundată` : ''}</div>
                    )}
                    {m.content}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-[11px] text-gray-400">✨ Asistent Virtual IC{m.model?.includes('opus') ? ' · 🔴 analiză aprofundată' : ''}{p.aratCost && m.cost_usd != null ? ` · cost ≈ ${Number(m.cost_usd).toFixed(3)} $` : ''}</div>
                    <div className="text-sm text-gray-800 leading-relaxed"><Markdown text={m.content} /></div>
                    {m.surse?.length > 0 && (
                      <div className="text-xs text-gray-500 space-y-0.5">
                        <div className="font-medium">Surse</div>
                        {m.surse.map(s => <a key={s.url} href={s.url} target="_blank" rel="noreferrer" className="block text-sky-700 hover:underline truncate">{s.titlu}</a>)}
                      </div>
                    )}
                    {m.propuneri?.map((pr, i) => {
                      const cheie = `${m.id}:${i}`
                      const tinta = tinte[cheie] ?? pr.cardId ?? focus ?? ''
                      return (
                        <div key={i} className="rounded-xl border border-teal-200 bg-teal-50/60 p-3 space-y-2">
                          <div className="text-xs font-semibold text-teal-900">
                            {pr.tip === 'raspuns' ? '✉️ Răspuns pentru client' : pr.tip === 'comentariu' ? '💬 Comentariu propus' : pr.tip === 'checklist' ? '☑️ Checklist propus' : `📄 Document: ${pr.titlu}`}
                          </div>
                          {pr.tip === 'raspuns' && pr.deVerificat && <div className="text-xs rounded-lg bg-amber-100 text-amber-900 px-3 py-2">⚠️ <b>De verificat înainte de trimitere</b>{pr.notaEchipa ? `: ${pr.notaEchipa}` : ''}</div>}
                          {pr.tip === 'raspuns' && !pr.deVerificat && pr.notaEchipa && <div className="text-xs text-gray-600"><b>Notă:</b> {pr.notaEchipa}</div>}
                          {pr.tip === 'checklist'
                            ? <ul className="text-sm text-gray-800 space-y-1">{pr.elemente?.map((e, j) => <li key={j}>☐ {e}</li>)}</ul>
                            : <div className={`text-sm text-gray-800 bg-white rounded-lg p-3 ${pr.tip === 'document' ? 'max-h-[28rem] overflow-y-auto' : ''}`}><Markdown text={pr.text ?? ''} /></div>}
                          <div className="flex flex-wrap items-center gap-2">
                            {pr.tip === 'raspuns' ? (
                              <span className="text-xs text-gray-500">Copiați-l și trimiteți-l clientului din Mesaje (sau folosiți acolo „✨ Răspuns AVIC”).</span>
                            ) : pr.aplicat ? (
                              <span className="text-xs text-teal-800">✓ Adăugat{pr.cardId ? ` pe „${titluCard(pr.cardId) || (pr.tip === 'document' ? pr.titlu : 'card')}”` : ''}</span>
                            ) : pr.tip === 'document' ? (
                              <button onClick={() => aplica(m, i)} className="text-xs rounded-lg bg-teal-700 text-white px-3 py-1.5 hover:bg-teal-800">Salvează ca card nou</button>
                            ) : (
                              <>
                                <select value={tinta} onChange={e => setTinte(t => ({ ...t, [cheie]: e.target.value }))} className="text-xs border border-gray-200 rounded px-2 py-1 max-w-[16rem]">
                                  <option value="">— alegeți cardul —</option>
                                  {p.carduri.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
                                </select>
                                <button disabled={!tinta} onClick={() => aplica(m, i)} className="text-xs rounded-lg bg-teal-700 text-white px-3 py-1.5 hover:bg-teal-800 disabled:opacity-40">
                                  {pr.tip === 'comentariu' ? 'Adaugă comentariul' : 'Adaugă în checklist'}
                                </button>
                              </>
                            )}
                            {pr.tip === 'document' && (
                              <button onClick={() => descarcaWord(pr.titlu || 'Document', pr.text ?? '')} className="text-xs rounded-lg border border-teal-300 text-teal-800 px-3 py-1.5 hover:bg-white">Descarcă Word</button>
                            )}
                            <button onClick={() => navigator.clipboard.writeText(pr.tip === 'checklist' ? (pr.elemente ?? []).map(e => `- ${e}`).join('\n') : pr.text ?? '')} className="text-xs text-gray-500 hover:text-gray-800">Copiază</button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            ))}

            {lucreaza && (
              <div className="text-sm text-gray-500 flex items-center gap-2">
                <span className="inline-block w-2 h-2 rounded-full bg-teal-600 animate-pulse" />
                Asistentul Virtual IC lucrează… Când citește analize, caută pe internet sau face o analiză aprofundată poate dura 1–3 minute.
              </div>
            )}
            {eroare && <div className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{eroare}</div>}
            <div ref={jos} />
          </div>
        </div>

        <div className="border-t border-gray-200 bg-white">
          <div className="max-w-3xl mx-auto px-4 py-3 space-y-2">
            <div className="flex items-center gap-2 text-xs text-gray-500">
              <span>Cardul în discuție:</span>
              <select value={focus ?? ''} onChange={e => setFocus(e.target.value || null)} className="border border-gray-200 rounded px-2 py-1 max-w-[18rem]">
                <option value="">— tot clientul —</option>
                {p.carduri.map(c => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
            </div>
            <div className="flex gap-2 items-end">
              <textarea
                value={text}
                onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); trimite() } }}
                rows={Math.min(8, Math.max(2, text.split('\n').length))}
                placeholder="Întrebați ceva despre acest client sau cereți un document… (Enter trimite, Shift+Enter rând nou)"
                className="flex-1 resize-none rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:border-teal-600"
              />
              <div className="flex flex-col gap-1.5">
                <button onClick={() => trimite()} disabled={lucreaza || !text.trim()} className="rounded-xl bg-teal-700 text-white px-4 py-2 text-sm hover:bg-teal-800 disabled:opacity-40">Trimite</button>
                <button onClick={() => trimite(undefined, true)} disabled={lucreaza || !text.trim()} title="Pentru cazuri grele: analiză aprofundată, mai atentă. Durează mai mult." className="rounded-xl bg-red-600 text-white px-3 py-1.5 text-xs hover:bg-red-700 disabled:opacity-40 whitespace-nowrap">🔴 Caz greu</button>
              </div>
            </div>
            <p className="text-[11px] text-gray-400">🔴 Caz greu = analiză aprofundată, pentru cazuri complicate. Asistentul poate greși. Deciziile medicale rămân la medicul curant; interpretările pentru client trec prin „Cere verificarea”.</p>
          </div>
        </div>
      </section>
    </div>
  )
}

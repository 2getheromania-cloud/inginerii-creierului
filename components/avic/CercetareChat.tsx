'use client'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import Markdown from '@/components/tabla/Markdown'
import { descarcaWord } from '@/components/tabla/ClientChat'

// Pagina „Cercetare”: Asistentul Virtual IC pentru întrebări generale, fără un client anume.
// Conversațiile sunt ale celui care le-a pornit.

interface Chat { id: string; title: string; updated_at: string }
interface Propunere { tip: string; text?: string; titlu?: string; deVerificat?: boolean; notaEchipa?: string }
interface Mesaj { id: string; role: 'user' | 'assistant'; content: string; propuneri: Propunere[]; surse: { url: string; titlu: string }[]; model?: string | null; cost_usd?: number | null; created_at: string }

const SUGESTII = [
  'Ce spun studiile despre berberină în rezistența la insulină? Dă-mi verdictul după Filtrul IC.',
  'Care sunt dovezile pentru dieta low-FODMAP în SIBO și ce spune protocolul nostru?',
  'Ce analize recomandă ghidurile pentru evaluarea completă în tiroidita Hashimoto?',
  'Fă-mi o fișă de o pagină pentru clienți despre magneziu și somn, cu ce e dovedit și ce nu.',
]

export default function CercetareChat({ chats: initiale, chatInitial, aratCost }: { chats: Chat[]; chatInitial: string | null; aratCost: boolean }) {
  const supabase = useRef(createClient()).current
  const [chats, setChats] = useState<Chat[]>(initiale)
  const [chatId, setChatId] = useState<string | null>(chatInitial && initiale.some(c => c.id === chatInitial) ? chatInitial : null)
  const [mesaje, setMesaje] = useState<Mesaj[]>([])
  const [text, setText] = useState('')
  const [lucreaza, setLucreaza] = useState(false)
  const [eroare, setEroare] = useState('')
  const [arataLista, setArataLista] = useState(false)
  const jos = useRef<HTMLDivElement>(null)

  const incarca = useCallback(async (id: string) => {
    const { data } = await supabase.from('avic_cercetare_mesaje').select('*').eq('chat_id', id).order('created_at')
    setMesaje((data ?? []) as Mesaj[])
  }, [supabase])
  useEffect(() => { if (chatId) incarca(chatId); else setMesaje([]) }, [chatId, incarca])
  useEffect(() => { jos.current?.scrollIntoView({ behavior: 'smooth' }) }, [mesaje.length, lucreaza])

  async function trimite(intrebare?: string, adanc = false) {
    const q = (intrebare ?? text).trim()
    if (!q || lucreaza) return
    setText(''); setEroare(''); setLucreaza(true)
    setMesaje(prev => [...prev, { id: `tmp-${Date.now()}`, role: 'user', content: q, propuneri: [], surse: adanc ? [{ url: '', titlu: 'adanc' }] : [], created_at: new Date().toISOString() }])
    try {
      const r = await fetch('/api/avic/cercetare', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ chatId, text: q, adanc }) })
      const d = await r.json().catch(() => ({}))
      if (d.chatId && d.chatId !== chatId) {
        setChatId(d.chatId)
        window.history.replaceState(null, '', `?chat=${d.chatId}`)
        const { data } = await supabase.from('avic_cercetare_chats').select('id, title, updated_at').order('updated_at', { ascending: false }).limit(100)
        setChats((data ?? []) as Chat[])
      } else if (d.chatId) await incarca(d.chatId)
      if (!r.ok) setEroare(d.error || 'Asistentul nu a putut răspunde.')
    } catch {
      setEroare('Conexiunea s-a întrerupt. Reîncărcați pagina peste un minut; răspunsul poate apărea în conversație.')
    } finally {
      setLucreaza(false)
    }
  }

  const noua = () => { setChatId(null); setMesaje([]); setEroare(''); window.history.replaceState(null, '', '?'); setArataLista(false) }

  return (
    <div className="flex-1 flex min-h-0">
      <aside className={`${arataLista ? 'flex' : 'hidden'} md:flex flex-col w-full md:w-72 shrink-0 border-r border-gray-200 bg-white min-h-0`}>
        <div className="p-3 border-b border-gray-100 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-gray-800">🔬 Cercetare</span>
            <Link href="/admin/tabla/ghid#cercetare" className="text-xs text-teal-700 hover:underline">❓ Cum o folosesc</Link>
          </div>
          <button onClick={noua} className="w-full rounded-lg bg-teal-700 text-white text-sm py-2 hover:bg-teal-800">+ Întrebare nouă</button>
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1">
          {chats.length === 0 && <p className="text-xs text-gray-400 p-2">Nicio cercetare încă.</p>}
          {chats.map(c => (
            <button key={c.id} onClick={() => { setChatId(c.id); window.history.replaceState(null, '', `?chat=${c.id}`); setArataLista(false) }}
              className={`w-full text-left rounded-lg px-3 py-2 text-sm ${c.id === chatId ? 'bg-teal-50 text-teal-900' : 'hover:bg-gray-50 text-gray-700'}`}>
              <div className="line-clamp-2">{c.title}</div>
              <div className="text-[11px] text-gray-400 mt-0.5">{new Date(c.updated_at).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short' })}</div>
            </button>
          ))}
        </div>
      </aside>

      <section className={`${arataLista ? 'hidden md:flex' : 'flex'} flex-1 flex-col min-w-0 min-h-0`}>
        <div className="md:hidden flex items-center gap-2 px-3 py-2 border-b border-gray-200 bg-white text-sm">
          <button onClick={() => setArataLista(true)} className="text-sky-700">☰ Cercetări</button>
          <span className="flex-1 truncate font-medium text-gray-700">🔬 Cercetare</span>
        </div>
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
            {mesaje.length === 0 && !lucreaza && (
              <div className="space-y-4">
                <div className="rounded-xl bg-white border border-gray-200 p-4 text-sm text-gray-700 space-y-2">
                  <p className="font-semibold text-gray-900">Cercetare cu Asistentul Virtual IC</p>
                  <p>Pentru întrebări generale, fără un client anume: ce spun studiile, ce spune linia IC, documente și fișe. Asistentul caută în biblioteca IC și în studii, cu surse, și dă verdictul după Filtrul dovezilor IC.</p>
                  <p className="text-gray-500">Pentru un client anume folosiți chatul din Tabla (✨ lângă numele lui): acolo asistentul îi vede dosarul. Conversațiile de aici sunt ale dumneavoastră.</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SUGESTII.map(s => <button key={s} onClick={() => trimite(s)} className="text-left text-sm rounded-full border border-teal-200 bg-white px-3 py-1.5 text-teal-800 hover:bg-teal-50">{s}</button>)}
                </div>
              </div>
            )}
            {mesaje.map(m => (
              <div key={m.id} className={m.role === 'user' ? 'flex justify-end' : ''}>
                {m.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-teal-700 text-white px-4 py-2.5 text-sm whitespace-pre-wrap">
                    {m.surse?.some(x => x.titlu === 'adanc') && <div className="text-[11px] text-teal-100 mb-0.5">🔴 analiză aprofundată</div>}
                    {m.content}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="text-[11px] text-gray-400">✨ Asistent Virtual IC{m.model?.includes('opus') ? ' · 🔴 analiză aprofundată' : ''}{aratCost && m.cost_usd != null ? ` · cost ≈ ${Number(m.cost_usd).toFixed(3)} $` : ''}</div>
                    <div className="text-sm text-gray-800 leading-relaxed"><Markdown text={m.content} /></div>
                    {m.surse?.filter(s => s.titlu !== 'adanc').length > 0 && (
                      <div className="text-xs text-gray-500 space-y-0.5">
                        <div className="font-medium">Surse</div>
                        {m.surse.filter(s => s.titlu !== 'adanc').map(s => s.url
                          ? <a key={s.url + s.titlu} href={s.url} target="_blank" rel="noreferrer" className="block text-sky-700 hover:underline truncate">{s.titlu}</a>
                          : <div key={s.titlu} className="truncate">{s.titlu}</div>)}
                      </div>
                    )}
                    {m.propuneri?.map((pr, i) => (
                      <div key={i} className="rounded-xl border border-teal-200 bg-teal-50/60 p-3 space-y-2">
                        <div className="text-xs font-semibold text-teal-900">{pr.tip === 'document' ? `📄 Document: ${pr.titlu}` : '✉️ Text pentru client'}</div>
                        {pr.deVerificat && <div className="text-xs rounded-lg bg-amber-100 text-amber-900 px-3 py-2">⚠️ <b>De verificat</b>{pr.notaEchipa ? `: ${pr.notaEchipa}` : ''}</div>}
                        <div className="text-sm text-gray-800 bg-white rounded-lg p-3 max-h-[28rem] overflow-y-auto"><Markdown text={pr.text ?? ''} /></div>
                        <div className="flex flex-wrap items-center gap-3">
                          {pr.tip === 'document' && <button onClick={() => descarcaWord(pr.titlu || 'Document', pr.text ?? '')} className="text-xs rounded-lg bg-teal-700 text-white px-3 py-1.5 hover:bg-teal-800">Descarcă Word</button>}
                          <button onClick={() => navigator.clipboard.writeText(pr.text ?? '')} className="text-xs text-gray-600 hover:text-gray-900">Copiază</button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {lucreaza && <div className="text-sm text-gray-500 flex items-center gap-2"><span className="inline-block w-2 h-2 rounded-full bg-teal-600 animate-pulse" />Asistentul Virtual IC caută în bibliotecă și în studii… poate dura 1–3 minute.</div>}
            {eroare && <div className="text-sm text-red-700 bg-red-50 rounded-lg px-3 py-2">{eroare}</div>}
            <div ref={jos} />
          </div>
        </div>
        <div className="border-t border-gray-200 bg-white">
          <div className="max-w-3xl mx-auto px-4 py-3 space-y-2">
            <div className="flex gap-2 items-end">
              <textarea value={text} onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); trimite() } }}
                rows={Math.min(8, Math.max(2, text.split('\n').length))}
                placeholder="Întrebați ce spun studiile, cereți o fișă sau un document… (Enter trimite, Shift+Enter rând nou)"
                className="flex-1 resize-none rounded-xl border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:border-teal-600" />
              <div className="flex flex-col gap-1.5">
                <button onClick={() => trimite()} disabled={lucreaza || !text.trim()} className="rounded-xl bg-teal-700 text-white px-4 py-2 text-sm hover:bg-teal-800 disabled:opacity-40">Trimite</button>
                <button onClick={() => trimite(undefined, true)} disabled={lucreaza || !text.trim()} title="Analiză aprofundată, pentru întrebări complicate" className="rounded-xl bg-red-600 text-white px-3 py-1.5 text-xs hover:bg-red-700 disabled:opacity-40 whitespace-nowrap">🔴 Caz greu</button>
              </div>
            </div>
            <p className="text-[11px] text-gray-400">Asistentul poate greși: verificați cifrele în sursele date. Deciziile medicale rămân la medicul curant.</p>
          </div>
        </div>
      </section>
    </div>
  )
}

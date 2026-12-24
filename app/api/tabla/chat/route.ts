// /api/tabla/chat — chatul de lucru cu Claude, pe fiecare client din Tabla. Doar pentru admini.
//
// Claude vede toate cardurile clientului (descrieri, checklist-uri, comentarii, lista atașamentelor),
// profilul și rapoartele zilnice din ultimele 30 de zile, dacă lista e legată de un cursant.
// Poate: citi analizele atașate (PDF, poze), căuta și citi pagini pe internet, propune comentarii,
// checklist-uri și documente întregi. Nu scrie nimic singur în Tabla: omul apasă „Adaugă”.
// Conversațiile se păstrează și le vede toată echipa.

import Anthropic from '@anthropic-ai/sdk'
import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'
export const maxDuration = 180

const client = new Anthropic({ maxRetries: 2 })
const TERMEN_MS = 165_000
const MAX_CONTEXT = 120_000
const MAX_FISIER = 15 * 1024 * 1024

// Prețuri în dolari pe milion de tokeni (platform.claude.com/docs/en/about-claude/pricing, dec. 2026)
const PRET: Record<string, { in: number; out: number; scrieCache: number; citesteCache: number }> = {
  sonnet: { in: 2, out: 10, scrieCache: 2.5, citesteCache: 0.1 },
  opus: { in: 4, out: 20, scrieCache: 5, citesteCache: 0.2 },
  haiku: { in: 0.1, out: 0.5, scrieCache: 0.125, citesteCache: 0.01 },
}
const PRET_CAUTARE = 0.01 // 10 $ la 1.000 de căutări

export interface Propunere {
  tip: 'comentariu' | 'checklist' | 'document'
  cardId?: string | null
  text?: string
  elemente?: string[]
  titlu?: string
  aplicat?: boolean
}

const SISTEM = `Te numești „Asistentul Virtual IC”. Ești asistentul de lucru al echipei Inginerii Creierului, în Tabla din aplicația lor, în conversația despre un singur client.
Programele: „Program Refacere Microbiom Intestinal” (6 luni, 24 de săptămâni, cu partea de tiroidă) și „Cele 7 Etape ale Vindecării”.
Vorbești cu un membru al echipei (medic, nutriționist, psiholog, fizioterapeut, mentor sau administratorul), nu cu clientul.

Cum lucrezi:
- Răspunzi în română, concret, fără introduceri. Lungimea o dă întrebarea.
- Datele clientului sunt mai jos. Te bazezi pe ele și spui clar ce nu apare în ele; nu ghicești.
- Analizele atașate le poți citi cu unealta citeste_atasament (PDF și poze). Citește-le când întrebarea ține de ele.
- Pentru informații generale actuale (studii, ghiduri, produse) poți căuta pe internet cu web_search și citi pagini cu web_fetch. Citezi sursele. Nu cauți pe internet date despre client.
- Pentru dovezi folosești Filtrul IC: pe ce treaptă e dovada (1 eprubetă, 2 animal, 3 marker la om, 4 randomizat pe analize, 5 randomizat pe ce contează; observaționalele între 3 și 4) și verdictul SOLID, PARȚIAL sau NU REZISTĂ.
- Inginerii Creierului sunt consultanță educațională, nu servicii medicale: nu pui diagnostice, nu prescrii și nu schimbi tratamente sau doze. Unde apare o decizie medicală, scrii că se discută cu medicul curant al clientului.
- Interpretarea analizelor nu merge direct la client în primele luni: când pregătești ceva medical pentru client, amintești de „Cere verificarea” de pe card.
- Datele sunt despre sănătatea unui om real: le folosești doar cât cere răspunsul.

Unelte care doar propun (omul decide dacă le adaugă în Tabla):
- propune_comentariu: un comentariu pe un card anume (situație la zi, rezumat, notă pentru echipă).
- propune_checklist: pași de bifat pe un card.
- creeaza_document: un document întreg (PFI, plan, rezumat de ședință, scrisoare pentru client, listă de analize), în Markdown. Omul îl poate salva ca card nou, descărca în Word sau copia.
Când ți se cere un document, îl scrii complet prin creeaza_document, nu în chat; în chat spui pe scurt ce conține. Pentru cardId folosești id-urile din date.`

const UNELTE_CLIENT: Anthropic.Tool[] = [
  {
    name: 'citeste_atasament',
    description: 'Citește conținutul unui atașament de pe cardurile clientului (PDF sau poză), după id-ul din listă.',
    input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'propune_comentariu',
    description: 'Propune un comentariu pe un card al clientului. Omul îl citește și decide dacă îl adaugă.',
    input_schema: {
      type: 'object',
      properties: { cardId: { type: 'string', description: 'Id-ul cardului, din date.' }, text: { type: 'string' } },
      required: ['cardId', 'text'],
    },
  },
  {
    name: 'propune_checklist',
    description: 'Propune elemente de checklist pe un card al clientului.',
    input_schema: {
      type: 'object',
      properties: { cardId: { type: 'string' }, elemente: { type: 'array', items: { type: 'string' } } },
      required: ['cardId', 'elemente'],
    },
  },
  {
    name: 'creeaza_document',
    description: 'Creează un document complet în Markdown (titluri cu #, liste, tabele, **bold**). Omul îl poate salva ca card nou în lista clientului, descărca în Word sau copia.',
    input_schema: {
      type: 'object',
      properties: { titlu: { type: 'string' }, continut: { type: 'string', description: 'Documentul întreg, în Markdown.' } },
      required: ['titlu', 'continut'],
    },
  },
]

const scurt = (s: string | null | undefined, n: number) => {
  const t = (s ?? '').trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}
const zi = (iso: string | null | undefined) => (iso ? String(iso).slice(0, 10) : '')

type SB = ReturnType<typeof createServiceClient>

async function construiesteContext(sb: SB, listId: string, focusCardId: string | null) {
  const { data: lista } = await sb.from('tabla_lists').select('id, name, profile_id').eq('id', listId).single()
  if (!lista) return null
  const { data: carduri } = await sb.from('tabla_cards')
    .select('id, title, description, created_at, due, due_done, assignee_id, label_ids, review_state, review_note, review_reply')
    .eq('list_id', listId).eq('archived', false).order('position').limit(120)
  const ids = (carduri ?? []).map(c => c.id)
  const [{ data: check }, { data: coment }, { data: atas }, { data: echipa }] = await Promise.all([
    ids.length ? sb.from('tabla_checklist_items').select('card_id, text, done').in('card_id', ids).order('position') : Promise.resolve({ data: [] as { card_id: string; text: string; done: boolean }[] }),
    ids.length ? sb.from('tabla_comments').select('card_id, author_id, body, created_at').in('card_id', ids).order('created_at', { ascending: false }).limit(300) : Promise.resolve({ data: [] as { card_id: string; author_id: string | null; body: string; created_at: string }[] }),
    ids.length ? sb.from('tabla_attachments').select('id, card_id, name, mime, storage_path, url, created_at').in('card_id', ids).order('created_at', { ascending: false }) : Promise.resolve({ data: [] as { id: string; card_id: string; name: string; mime: string | null; storage_path: string | null; url: string | null; created_at: string }[] }),
    sb.from('profiles').select('id, name, email').eq('role', 'admin'),
  ])
  const nume = (id: string | null) => {
    const p = (echipa ?? []).find(x => x.id === id)
    return p ? (p.name || p.email.split('@')[0]) : id ? 'cineva din echipă' : 'Trello'
  }

  const parti: string[] = []
  parti.push(`AZI: ${new Date().toISOString().slice(0, 10)}. CLIENTUL (lista din Tabla): „${lista.name}”.`)

  if (lista.profile_id) {
    const de30 = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
    const [{ data: p }, { data: rap }] = await Promise.all([
      sb.from('profiles').select('name, week, app_start_date, flags, protocols, active').eq('id', lista.profile_id).single(),
      sb.from('daily_reports').select('date, sliders, symptoms, checks, note').eq('user_id', lista.profile_id).gte('date', de30).order('date', { ascending: false }),
    ])
    if (p) {
      const flags = p.flags ? Object.entries(p.flags).filter(([, v]) => v).map(([k]) => k).join(', ') : ''
      parti.push([`## Profilul din aplicație`,
        `Nume: ${p.name ?? '—'} · Săptămâna din program: ${p.week ?? '—'} · Data de start: ${p.app_start_date ?? 'necompletată'} · Activ: ${p.active === false ? 'nu' : 'da'}`,
        flags ? `Protocoale bifate: ${flags}` : '', p.protocols?.length ? `Protocoale active: ${p.protocols.join(', ')}` : ''].filter(Boolean).join('\n'))
    }
    parti.push(rap?.length ? `## Rapoartele zilnice, ultimele 30 de zile (${rap.length})\n` + rap.map(r => {
      const s = r.sliders ? Object.entries(r.sliders).map(([k, v]) => `${k} ${v}`).join(', ') : ''
      const simpt = Array.isArray(r.symptoms) ? r.symptoms.map((x: { name?: string; intensity?: number }) => x?.name + (x?.intensity != null ? ` ${x.intensity}` : '')).filter(Boolean).join(', ') : ''
      const ch = r.checks as { movement?: boolean; steps?: number; total_water_ml?: number } | null
      const extra = ch ? [ch.movement ? 'mișcare' : '', ch.steps ? `${ch.steps} pași` : '', ch.total_water_ml ? `${ch.total_water_ml} ml apă` : ''].filter(Boolean).join(', ') : ''
      return `- ${r.date}: ${s}${simpt ? ` · simptome: ${simpt}` : ''}${extra ? ` · ${extra}` : ''}${r.note ? ` · notă: „${scurt(r.note, 300)}”` : ''}`
    }).join('\n') : '## Rapoartele zilnice: niciun raport în ultimele 30 de zile.')
  } else {
    parti.push('Lista nu e legată de un cont de cursant, deci nu există profil și rapoarte din aplicație.')
  }

  // cardul pe care s-a deschis conversația, primul și întreg
  const ordonate = [...(carduri ?? [])].sort((a, b) => (a.id === focusCardId ? -1 : b.id === focusCardId ? 1 : 0))
  parti.push(`## Cardurile clientului (${ordonate.length})` + (focusCardId ? `\nConversația a fost deschisă de pe cardul ${focusCardId}; „acest card” înseamnă el.` : ''))
  for (const c of ordonate) {
    const ch = (check ?? []).filter(x => x.card_id === c.id)
    const co = (coment ?? []).filter(x => x.card_id === c.id).slice(0, 15)
    const at = (atas ?? []).filter(x => x.card_id === c.id)
    parti.push([
      `### ${c.title}  [cardId: ${c.id}]`,
      `Creat ${zi(c.created_at)}${c.due ? ` · termen ${zi(c.due)}${c.due_done ? ' (făcut)' : ''}` : ''}${c.assignee_id ? ` · responsabil ${nume(c.assignee_id)}` : ''}${c.review_state && c.review_state !== 'none' ? ` · verificare: ${c.review_state}` : ''}`,
      scurt(c.description, c.id === focusCardId ? 15000 : 4000) || '(fără descriere)',
      c.review_note ? `Cererea de verificare: „${scurt(c.review_note, 500)}”${c.review_reply ? `; răspuns: „${scurt(c.review_reply, 500)}”` : ''}` : '',
      ch.length ? `Checklist: ${ch.map(x => `[${x.done ? 'x' : ' '}] ${x.text}`).join(' · ')}` : '',
      at.length ? `Atașamente: ${at.map(a => `${a.name} (${zi(a.created_at)}, ${a.storage_path ? (a.mime || 'fișier') : 'link'}, id ${a.id})`).join('; ')}` : '',
      co.length ? `Comentarii:\n${co.map(x => `- ${zi(x.created_at)} ${nume(x.author_id)}: ${scurt(x.body, 800)}`).join('\n')}` : '',
    ].filter(Boolean).join('\n'))
  }

  let context = parti.join('\n\n')
  if (context.length > MAX_CONTEXT) context = context.slice(0, MAX_CONTEXT) + '\n…(context tăiat; cele mai vechi carduri lipsesc)'
  return { lista, context, atasamente: atas ?? [], carduri: new Set(ids) }
}

async function citesteAtasament(sb: SB, id: string, permise: { id: string; name: string; mime: string | null; storage_path: string | null; url: string | null }[]): Promise<Anthropic.ToolResultBlockParam['content']> {
  const a = permise.find(x => x.id === id)
  if (!a) return 'Atașamentul nu există pe cardurile acestui client.'
  if (!a.storage_path) return `E un link, nu un fișier: ${a.url}. Dacă e o pagină publică, o poți citi cu web_fetch.`
  const mime = (a.mime || '').toLowerCase()
  const ePdf = mime === 'application/pdf' || /\.pdf$/i.test(a.name)
  const imagine = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].find(t => t === mime) ||
    (/\.jpe?g$/i.test(a.name) ? 'image/jpeg' : /\.png$/i.test(a.name) ? 'image/png' : /\.webp$/i.test(a.name) ? 'image/webp' : null)
  if (!ePdf && !imagine) return `Nu pot citi acest tip de fișier (${a.name}). Pot citi PDF-uri și poze.`
  const { data, error } = await sb.storage.from('tabla').download(a.storage_path)
  if (error || !data) return 'Fișierul nu a putut fi descărcat.'
  const buf = Buffer.from(await data.arrayBuffer())
  if (buf.length > MAX_FISIER) return `Fișierul e prea mare (${Math.round(buf.length / 1e6)} MB).`
  const b64 = buf.toString('base64')
  if (ePdf) return [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64 }, title: a.name }]
  return [{ type: 'image', source: { type: 'base64', media_type: imagine as 'image/jpeg', data: b64 } }, { type: 'text', text: a.name }]
}

export async function POST(req: Request) {
  const pornit = Date.now()
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'neautentificat' }, { status: 401 })
  const sb = createServiceClient()
  const { data: eu } = await sb.from('profiles').select('id, name, email, role').eq('id', user.id).single()
  if (!eu || eu.role !== 'admin') return NextResponse.json({ error: 'doar adminii' }, { status: 403 })
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Asistentul nu e configurat (lipsește cheia API).' }, { status: 503 })

  let body: { listId?: string; chatId?: string | null; text?: string; cardId?: string | null; adanc?: boolean }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'cerere invalidă' }, { status: 400 }) }
  const listId = typeof body.listId === 'string' ? body.listId : ''
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 8000) : ''
  const focus = typeof body.cardId === 'string' ? body.cardId : null
  // „Analiză aprofundată”: Opus, pentru cazurile grele (costă cam de două ori cât Sonnet)
  const adanc = body.adanc === true
  const model = adanc ? (process.env.TABLA_MODEL_ADANC || 'claude-opus-5-5') : (process.env.TABLA_MODEL || 'claude-sonnet-5-5')
  if (!listId || !text) return NextResponse.json({ error: 'lipsește întrebarea' }, { status: 400 })

  const ctx = await construiesteContext(sb, listId, focus)
  if (!ctx) return NextResponse.json({ error: 'clientul nu există' }, { status: 404 })

  // conversația: existentă (a acestui client) sau nouă
  let chatId = typeof body.chatId === 'string' ? body.chatId : null
  if (chatId) {
    const { data: ch } = await sb.from('tabla_chats').select('id, list_id').eq('id', chatId).single()
    if (!ch || ch.list_id !== listId) chatId = null
  }
  if (!chatId) {
    const { data: nou, error } = await sb.from('tabla_chats').insert({ list_id: listId, title: scurt(text, 70), created_by: user.id }).select('id').single()
    if (error || !nou) return NextResponse.json({ error: 'conversația nu s-a putut crea' }, { status: 500 })
    chatId = nou.id
  }
  const { data: istoric } = await sb.from('tabla_chat_messages').select('role, content, author_id').eq('chat_id', chatId).order('created_at', { ascending: false }).limit(30)
  await sb.from('tabla_chat_messages').insert({ chat_id: chatId, role: 'user', content: text, author_id: user.id, surse: adanc ? [{ url: '', titlu: 'adanc' }] : [] })

  const autor = (id: string | null) => id === user.id ? (eu.name || eu.email.split('@')[0]) : 'un coleg'
  const messages: Anthropic.MessageParam[] = []
  for (const m of [...(istoric ?? [])].reverse()) {
    const ultimul = messages[messages.length - 1]
    const continut = m.role === 'user' ? `(${autor(m.author_id)}) ${m.content}` : (m.content || '(propuneri trimise)')
    if (ultimul && ultimul.role === m.role) ultimul.content = `${ultimul.content}\n\n${continut}`
    else messages.push({ role: m.role as 'user' | 'assistant', content: continut })
  }
  while (messages.length && messages[0].role !== 'user') messages.shift()
  const intrebare = `(${eu.name || eu.email.split('@')[0]}) ${text}`
  if (messages.length && messages[messages.length - 1].role === 'user') {
    messages[messages.length - 1].content = `${messages[messages.length - 1].content}\n\n${intrebare}`
  } else messages.push({ role: 'user', content: intrebare })

  const propuneri: Propunere[] = []
  const surse: { url: string; titlu: string }[] = []
  const texte: string[] = []
  const tok = { intrare: 0, iesire: 0, scrieCache: 0, citesteCache: 0, cautari: 0 }

  try {
    for (let pas = 0; pas < 10; pas++) {
      const ramas = TERMEN_MS - (Date.now() - pornit)
      if (ramas < 15_000) { texte.push('(M-am oprit aici ca să nu depășesc timpul. Întrebați din nou ca să continui.)'); break }
      const res = await client.messages.create({
        model,
        max_tokens: adanc ? 16000 : 12000,
        system: [
          { type: 'text', text: SISTEM },
          { type: 'text', text: `DATELE CLIENTULUI DIN TABLA:\n\n${ctx.context}`, cache_control: { type: 'ephemeral' } },
        ],
        tools: [
          { type: 'web_search_20260209', name: 'web_search', max_uses: 5 } as unknown as Anthropic.Tool,
          { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: 5, max_content_tokens: 15000 } as unknown as Anthropic.Tool,
          ...UNELTE_CLIENT,
        ],
        messages,
      }, { signal: AbortSignal.timeout(ramas) })

      const u = res.usage as unknown as { input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; server_tool_use?: { web_search_requests?: number } }
      tok.intrare += u.input_tokens ?? 0
      tok.iesire += u.output_tokens ?? 0
      tok.scrieCache += u.cache_creation_input_tokens ?? 0
      tok.citesteCache += u.cache_read_input_tokens ?? 0
      tok.cautari += u.server_tool_use?.web_search_requests ?? 0
      for (const b of res.content) {
        if (b.type === 'text') {
          if (b.text.trim()) texte.push(b.text.trim())
          const cit = (b as unknown as { citations?: { url?: string; title?: string }[] }).citations
          for (const c of cit ?? []) if (c.url && !surse.some(s => s.url === c.url)) surse.push({ url: c.url, titlu: c.title || c.url })
        }
      }
      const cereri = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
      if (res.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: res.content }); continue }
      if (res.stop_reason !== 'tool_use' || !cereri.length) break

      messages.push({ role: 'assistant', content: res.content })
      const rezultate: Anthropic.ToolResultBlockParam[] = []
      for (const c of cereri) {
        const inp = c.input as Record<string, unknown>
        let rez: Anthropic.ToolResultBlockParam['content'] = 'Propunerea a fost arătată omului; el decide dacă o adaugă.'
        if (c.name === 'citeste_atasament') {
          rez = await citesteAtasament(sb, String(inp.id ?? ''), ctx.atasamente)
        } else if (c.name === 'propune_comentariu' && typeof inp.text === 'string') {
          const cardId = typeof inp.cardId === 'string' && ctx.carduri.has(inp.cardId) ? inp.cardId : focus
          propuneri.push({ tip: 'comentariu', cardId, text: inp.text.slice(0, 10000) })
        } else if (c.name === 'propune_checklist' && Array.isArray(inp.elemente)) {
          const cardId = typeof inp.cardId === 'string' && ctx.carduri.has(inp.cardId) ? inp.cardId : focus
          const el = inp.elemente.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim().slice(0, 300)).slice(0, 30)
          if (el.length) propuneri.push({ tip: 'checklist', cardId, elemente: el })
        } else if (c.name === 'creeaza_document' && typeof inp.continut === 'string') {
          propuneri.push({ tip: 'document', titlu: String(inp.titlu ?? 'Document').slice(0, 150), text: inp.continut.slice(0, 60000) })
        } else {
          rez = 'Unealtă necunoscută.'
        }
        rezultate.push({ type: 'tool_result', tool_use_id: c.id, content: rez })
      }
      messages.push({ role: 'user', content: rezultate })
    }
  } catch (e) {
    console.error('tabla/chat', e)
    const detaliu = e instanceof Error ? e.message.slice(0, 300) : String(e)
    const mesaj = /credit balance/i.test(detaliu)
      ? 'Contul API Anthropic al aplicației nu mai are credit. Administratorul îl reîncarcă din console.anthropic.com → Plans & Billing, apoi întrebarea se poate trimite din nou.'
      : e instanceof Anthropic.APIError && e.status === 429
      ? 'Prea multe cereri deodată. Încercați din nou peste un minut.'
      : `Asistentul nu a putut răspunde acum. Încercați din nou. (${detaliu})`
    if (!texte.length && !propuneri.length) {
      await sb.from('tabla_chat_messages').insert({ chat_id: chatId, role: 'assistant', content: `⚠️ ${mesaj}` })
      return NextResponse.json({ error: mesaj, chatId }, { status: 502 })
    }
  }

  const pr = PRET[model.includes('opus') ? 'opus' : model.includes('haiku') ? 'haiku' : 'sonnet']
  const cost = (tok.intrare * pr.in + tok.iesire * pr.out + tok.scrieCache * pr.scrieCache + tok.citesteCache * pr.citesteCache) / 1e6 + tok.cautari * PRET_CAUTARE
  console.log('tabla/chat cost', model, JSON.stringify(tok), cost.toFixed(4))
  const raspuns = texte.join('\n\n') || (propuneri.length ? 'Am pregătit propunerea de mai jos.' : 'Nu am un răspuns.')
  const { data: salvat } = await sb.from('tabla_chat_messages')
    .insert({ chat_id: chatId, role: 'assistant', content: raspuns, propuneri, surse, model, tokeni: tok, cost_usd: Number(cost.toFixed(4)) })
    .select('*').single()
  await sb.from('tabla_chats').update({ updated_at: new Date().toISOString() }).eq('id', chatId)
  return NextResponse.json({ chatId, mesaj: salvat })
}

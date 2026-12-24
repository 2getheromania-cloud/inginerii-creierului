// /api/tabla/chat — chatul de lucru cu Asistentul Virtual IC, pe fiecare client din Tabla. Doar pentru admini.
// Motorul (context, biblioteca IC, unelte, bucla cu Claude) e în lib/avic/motor.ts.

import type Anthropic from '@anthropic-ai/sdk'
import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { REGULI_IC, alegeModel, construiesteContext, ruleaza, scurt } from '@/lib/avic/motor'

export type { Propunere } from '@/lib/avic/motor'

export const dynamic = 'force-dynamic'
export const maxDuration = 180

const SISTEM = `${REGULI_IC}

Aici ești în Tabla, în conversația echipei despre un singur client. Vorbești cu un membru al echipei (medic, nutriționist, psiholog, fizioterapeut, mentor sau administratorul), nu cu clientul.
- Analizele atașate le poți citi cu citeste_atasament (PDF și poze). Citește-le când întrebarea ține de ele.
- Când pregătești ceva medical pentru client, amintești de „Cere verificarea” de pe card.

Unelte care doar propun (omul decide dacă le adaugă în Tabla):
- propune_comentariu: un comentariu pe un card anume (situație la zi, rezumat, notă pentru echipă).
- propune_checklist: pași de bifat pe un card.
- creeaza_document: un document întreg (PFI, plan, rezumat de ședință, scrisoare pentru client, listă de analize), în Markdown.
- propune_raspuns_client: răspunsul gata de trimis pentru o întrebare a clientului.
Când ți se cere un document, îl scrii complet prin creeaza_document, nu în chat; în chat spui pe scurt ce conține. Pentru cardId folosești id-urile din date.`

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
  // „Caz greu”: Opus, pentru analize aprofundate (costă cam de două ori cât Sonnet)
  const adanc = body.adanc === true
  const model = alegeModel(adanc)
  if (!listId || !text) return NextResponse.json({ error: 'lipsește întrebarea' }, { status: 400 })

  const ctx = await construiesteContext(sb, listId, focus)
  if (!ctx) return NextResponse.json({ error: 'clientul nu există' }, { status: 404 })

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

  const r = await ruleaza({ sb, model, adanc, sistem: SISTEM, context: ctx.context, messages, atasamente: ctx.atasamente, carduri: ctx.carduri, focus, cuTabla: true, pornit })

  if (r.eroare && !r.texte.length && !r.propuneri.length) {
    await sb.from('tabla_chat_messages').insert({ chat_id: chatId, role: 'assistant', content: `⚠️ ${r.eroare}`, model, tokeni: r.tok, cost_usd: r.cost })
    return NextResponse.json({ error: r.eroare, chatId }, { status: 502 })
  }
  const raspuns = r.texte.join('\n\n') || (r.propuneri.length ? 'Am pregătit propunerea de mai jos.' : 'Nu am un răspuns.')
  const { data: salvat } = await sb.from('tabla_chat_messages')
    .insert({ chat_id: chatId, role: 'assistant', content: raspuns, propuneri: r.propuneri, surse: r.surse, model, tokeni: r.tok, cost_usd: r.cost })
    .select('*').single()
  await sb.from('tabla_chats').update({ updated_at: new Date().toISOString() }).eq('id', chatId)
  return NextResponse.json({ chatId, mesaj: salvat })
}

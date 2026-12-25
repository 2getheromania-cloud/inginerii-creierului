// /api/avic/cercetare — Asistentul Virtual IC pentru întrebări generale, fără un client anume.
// Caută în biblioteca IC și în studii, aplică Filtrul dovezilor IC, poate scrie documente.
// Nu încarcă dosarul niciunui client, deci e mai ieftin decât chatul din Tabla.
// Conversațiile se păstrează pe numele celui care le-a pornit. Doar adminii.

import type Anthropic from '@anthropic-ai/sdk'
import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { REGULI_IC, alegeModel, noteazaUtilizare, ruleaza, scurt } from '@/lib/avic/motor'
import { esteProprietar } from '@/lib/avic/proprietar'

export const dynamic = 'force-dynamic'
export const maxDuration = 180

const SISTEM = `${REGULI_IC}

Aici ești în pagina „Cercetare”: un membru al echipei (de obicei medicul, nutriționistul sau psihologul) îți pune o întrebare generală, de studiu, fără un client anume.
- Nu ai dosarul unui client. Dacă întrebarea pare să fie despre un client anume, spune că pentru asta e chatul din Tabla, de la clientul respectiv.
- Lucrezi ca un cercetător riguros: biblioteca IC întâi (ce spune linia echipei), apoi studiile (meta-analize, studii randomizate, ghiduri), cu sursele numite și verdictul după Filtrul dovezilor IC.
- Răspunsul e pentru un profesionist: poți folosi termeni de specialitate, dar rămâi clar și structurat. Dai cifrele (N, design, mărimea efectului), nu adjective.
- Când ți se cere un document (ghid, fișă, rezumat de studii, material pentru clienți), îl scrii complet prin creeaza_document; în chat spui pe scurt ce conține.
- Când ți se cere un text pentru un client (generic), îl scrii prin propune_raspuns_client.`

const CONTEXT = 'Nu e vorba de un client anume. Nu ai date despre clienți în această conversație.'

export async function POST(req: Request) {
  const pornit = Date.now()
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'neautentificat' }, { status: 401 })
  const sb = createServiceClient()
  const { data: eu } = await sb.from('profiles').select('id, name, email, role').eq('id', user.id).single()
  if (!eu || eu.role !== 'admin') return NextResponse.json({ error: 'doar adminii' }, { status: 403 })
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Asistentul nu e configurat (lipsește cheia API).' }, { status: 503 })

  let body: { chatId?: string | null; text?: string; adanc?: boolean }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'cerere invalidă' }, { status: 400 }) }
  const text = typeof body.text === 'string' ? body.text.trim().slice(0, 8000) : ''
  if (!text) return NextResponse.json({ error: 'lipsește întrebarea' }, { status: 400 })
  const adanc = body.adanc === true
  const model = alegeModel(adanc)

  let chatId = typeof body.chatId === 'string' ? body.chatId : null
  if (chatId) {
    const { data: ch } = await sb.from('avic_cercetare_chats').select('id, user_id').eq('id', chatId).single()
    if (!ch || ch.user_id !== user.id) chatId = null
  }
  if (!chatId) {
    const { data: nou, error } = await sb.from('avic_cercetare_chats').insert({ user_id: user.id, title: scurt(text, 70) }).select('id').single()
    if (error || !nou) return NextResponse.json({ error: 'conversația nu s-a putut crea' }, { status: 500 })
    chatId = nou.id
  }
  const { data: istoric } = await sb.from('avic_cercetare_mesaje').select('role, content').eq('chat_id', chatId).order('created_at', { ascending: false }).limit(30)
  await sb.from('avic_cercetare_mesaje').insert({ chat_id: chatId, role: 'user', content: text, surse: adanc ? [{ url: '', titlu: 'adanc' }] : [] })

  const messages: Anthropic.MessageParam[] = []
  for (const m of [...(istoric ?? [])].reverse()) {
    const ultimul = messages[messages.length - 1]
    const continut = m.content || '(propuneri trimise)'
    if (ultimul && ultimul.role === m.role) ultimul.content = `${ultimul.content}\n\n${continut}`
    else messages.push({ role: m.role as 'user' | 'assistant', content: continut })
  }
  while (messages.length && messages[0].role !== 'user') messages.shift()
  if (messages.length && messages[messages.length - 1].role === 'user') messages[messages.length - 1].content = `${messages[messages.length - 1].content}\n\n${text}`
  else messages.push({ role: 'user', content: text })

  const r = await ruleaza({ sb, model, adanc, sistem: SISTEM, context: CONTEXT, messages, atasamente: [], carduri: new Set(), focus: null, cuTabla: false, cuDocumente: true, pornit })
  await noteazaUtilizare(sb, { userId: user.id, tip: 'cercetare', model, tokeni: r.tok, cost: r.cost })

  if (r.eroare && !r.texte.length && !r.propuneri.length) {
    await sb.from('avic_cercetare_mesaje').insert({ chat_id: chatId, role: 'assistant', content: `⚠️ ${r.eroare}`, model, tokeni: r.tok, cost_usd: r.cost })
    return NextResponse.json({ error: r.eroare, chatId }, { status: 502 })
  }
  const raspuns = r.texte.join('\n\n') || (r.propuneri.length ? 'Am pregătit propunerea de mai jos.' : 'Nu am un răspuns.')
  const { data: salvat } = await sb.from('avic_cercetare_mesaje')
    .insert({ chat_id: chatId, role: 'assistant', content: raspuns, propuneri: r.propuneri, surse: r.surse, model, tokeni: r.tok, cost_usd: r.cost })
    .select('*').single()
  await sb.from('avic_cercetare_chats').update({ updated_at: new Date().toISOString() }).eq('id', chatId)
  if (salvat && !esteProprietar(eu.email)) salvat.cost_usd = null
  return NextResponse.json({ chatId, mesaj: salvat })
}

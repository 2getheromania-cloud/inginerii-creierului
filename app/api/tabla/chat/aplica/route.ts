// /api/tabla/chat/aplica — omul din echipă confirmă o propunere a lui Claude din chatul clientului.
// Comentariul se scrie pe numele celui care confirmă, cu mențiunea că textul a fost propus de Claude.

import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import type { Propunere } from '../route'

export const dynamic = 'force-dynamic'

export async function POST(req: Request) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'neautentificat' }, { status: 401 })
  const sb = createServiceClient()
  const { data: eu } = await sb.from('profiles').select('role').eq('id', user.id).single()
  if (eu?.role !== 'admin') return NextResponse.json({ error: 'doar adminii' }, { status: 403 })

  let body: { mesajId?: string; index?: number; cardId?: string | null }
  try { body = await req.json() } catch { return NextResponse.json({ error: 'cerere invalidă' }, { status: 400 }) }
  const { data: m } = await sb.from('tabla_chat_messages').select('id, chat_id, propuneri').eq('id', body.mesajId ?? '').single()
  if (!m) return NextResponse.json({ error: 'mesajul nu există' }, { status: 404 })
  const lista = (m.propuneri ?? []) as Propunere[]
  const i = Number(body.index)
  const pr = lista[i]
  if (!pr) return NextResponse.json({ error: 'propunerea nu există' }, { status: 404 })
  if (pr.aplicat) return NextResponse.json({ error: 'propunerea a fost deja adăugată' }, { status: 409 })

  const { data: chat } = await sb.from('tabla_chats').select('list_id').eq('id', m.chat_id).single()
  if (!chat) return NextResponse.json({ error: 'conversația nu există' }, { status: 404 })

  // cardul țintă trebuie să fie al aceluiași client
  const cardId = (typeof body.cardId === 'string' && body.cardId) || pr.cardId || null
  let cardTinta: string | null = null
  if (pr.tip !== 'document') {
    if (!cardId) return NextResponse.json({ error: 'alegeți cardul' }, { status: 400 })
    const { data: c } = await sb.from('tabla_cards').select('id, list_id').eq('id', cardId).single()
    if (!c || c.list_id !== chat.list_id) return NextResponse.json({ error: 'cardul nu e al acestui client' }, { status: 400 })
    cardTinta = c.id
  }

  if (pr.tip === 'comentariu' && pr.text) {
    const { error } = await sb.from('tabla_comments').insert({ card_id: cardTinta, author_id: user.id, body: `${pr.text}\n\n_✨ Propus de Claude în chatul clientului._` })
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  } else if (pr.tip === 'checklist' && pr.elemente?.length) {
    const { data: ult } = await sb.from('tabla_checklist_items').select('position').eq('card_id', cardTinta).order('position', { ascending: false }).limit(1)
    let poz = (ult?.[0]?.position ?? 0) + 1024
    const randuri = pr.elemente.map(text => ({ card_id: cardTinta, text, position: (poz += 1024) }))
    const { error } = await sb.from('tabla_checklist_items').insert(randuri)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  } else if (pr.tip === 'document' && pr.text) {
    const { data: ult } = await sb.from('tabla_cards').select('position').eq('list_id', chat.list_id).order('position', { ascending: false }).limit(1)
    const { data: nou, error } = await sb.from('tabla_cards').insert({
      list_id: chat.list_id, title: `📄 ${pr.titlu || 'Document'}`, created_by: user.id,
      description: `${pr.text}\n\n_✨ Document creat de Claude în chatul clientului._`,
      position: (ult?.[0]?.position ?? 0) + 1024,
    }).select('id').single()
    if (error || !nou) return NextResponse.json({ error: error?.message ?? 'cardul nu s-a creat' }, { status: 500 })
    cardTinta = nou.id
  } else {
    return NextResponse.json({ error: 'propunere goală' }, { status: 400 })
  }

  lista[i] = { ...pr, aplicat: true, cardId: cardTinta }
  await sb.from('tabla_chat_messages').update({ propuneri: lista }).eq('id', m.id)
  return NextResponse.json({ ok: true, cardId: cardTinta, propuneri: lista })
}

// /api/tabla/verificare/inchis — după „✓ Am verificat”: anunță adminul care a cerut verificarea.
// Primește email și notificare push, cu titlul cardului, clientul, răspunsul și linkul direct la card.
// Răspunsul rămâne și ca comentariu pe card, ca să se vadă în istoricul lui.

import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { sendManualNotification } from '@/lib/email/resend'
import { sendPushToUser } from '@/lib/push'

export const dynamic = 'force-dynamic'

const APP_URL = 'https://app.ingineriicreierului.ro'

export async function POST(req: Request) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'neautentificat' }, { status: 401 })
  const sb = createServiceClient()
  const { data: eu } = await sb.from('profiles').select('id, name, email, role').eq('id', user.id).single()
  if (eu?.role !== 'admin') return NextResponse.json({ error: 'doar adminii' }, { status: 403 })

  const body = await req.json().catch(() => ({})) as { cardId?: string }
  const { data: card } = await sb.from('tabla_cards')
    .select('id, title, review_state, review_note, review_reply, review_requested_by, tabla_lists!inner(name, board_id)')
    .eq('id', body.cardId ?? '').single()
  if (!card) return NextResponse.json({ error: 'cardul nu există' }, { status: 404 })
  if (card.review_state !== 'done') return NextResponse.json({ error: 'cardul nu e marcat verificat' }, { status: 400 })

  const lista = card.tabla_lists as unknown as { name: string; board_id: string }
  const cine = eu.name?.trim() || eu.email.split('@')[0]
  const raspuns = (card.review_reply ?? '').trim()
  const link = `${APP_URL}/admin/tabla/${lista.board_id}?card=${card.id}`

  // comentariul pe card, ca răspunsul să rămână în istoric
  await sb.from('tabla_comments').insert({
    card_id: card.id, author_id: user.id,
    body: `✓ **Verificat**${raspuns ? `\n\n${raspuns}` : ''}`,
  })

  const destinatarId = card.review_requested_by
  if (!destinatarId || destinatarId === user.id) return NextResponse.json({ ok: true, anuntat: 'sărit' })
  const { data: dest } = await sb.from('profiles').select('email, name').eq('id', destinatarId).single()
  if (!dest) return NextResponse.json({ ok: true, anuntat: 'fără destinatar' })

  const rezultat: string[] = []
  try {
    await sendManualNotification(
      dest.email,
      `Verificat: ${card.title}`,
      [
        `${cine} a verificat cardul pe care l-ați marcat.`,
        '',
        `Client: ${lista.name}`,
        `Card: ${card.title}`,
        card.review_note ? `\nCe ați cerut:\n${card.review_note}` : '',
        raspuns ? `\nRăspunsul:\n${raspuns}` : '\nFără mesaj: verificarea e în regulă.',
        '',
        `Deschide cardul: ${link}`,
      ].join('\n'),
    )
    rezultat.push('email')
  } catch (e) { console.error('[verificare/inchis] email:', e) }
  try {
    await sendPushToUser(destinatarId, {
      title: `✓ Verificat: ${card.title}`,
      body: `${lista.name} · ${raspuns ? raspuns.slice(0, 120) : `verificat de ${cine}`}`,
      url: `/admin/tabla/${lista.board_id}?card=${card.id}`,
    })
    rezultat.push('push')
  } catch { /* fără abonament push: rămâne emailul */ }
  return NextResponse.json({ ok: true, anuntat: rezultat })
}

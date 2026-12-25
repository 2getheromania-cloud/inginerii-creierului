// /api/avic/raspuns — ciorna Asistentului Virtual IC pentru ultimele mesaje ale unui client, în Mesaje.
// Doar adminii, doar în conversații cu un client. Ciorna nu se trimite singură: intră în caseta
// de scris, omul o citește, o editează și apasă „Trimite”.

import type Anthropic from '@anthropic-ai/sdk'
import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { REGULI_IC, alegeModel, contextPentruClient, noteazaUtilizare, ruleaza, scurt } from '@/lib/avic/motor'
import { esteProprietar } from '@/lib/avic/proprietar'

export const dynamic = 'force-dynamic'
export const maxDuration = 180

const SISTEM = `${REGULI_IC}

Aici pregătești, pentru echipă, răspunsul la ultimele mesaje primite de la client în chatul aplicației.
- Citești conversația de mai jos și identifici ce a întrebat clientul de la ultimul răspuns al echipei (pot fi mai multe întrebări; le acoperi pe toate).
- Cauți în biblioteca IC și verifici studiile, apoi scrii răspunsul prin propune_raspuns_client. Exact o propunere.
- Dacă ultimele mesaje ale clientului nu conțin o întrebare (de ex. „mulțumesc”), propui un răspuns scurt și cald.
- În textul tău (nu în propunere) scrii echipei, în 1–3 rânduri, pe ce te-ai bazat.`

export async function POST(req: Request) {
  const pornit = Date.now()
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'neautentificat' }, { status: 401 })
  const sb = createServiceClient()
  const { data: eu } = await sb.from('profiles').select('id, name, email, role').eq('id', user.id).single()
  if (!eu || eu.role !== 'admin') return NextResponse.json({ error: 'doar adminii' }, { status: 403 })
  if (!process.env.ANTHROPIC_API_KEY) return NextResponse.json({ error: 'Asistentul nu e configurat (lipsește cheia API).' }, { status: 503 })

  const body = await req.json().catch(() => ({})) as { conversationId?: string; adanc?: boolean; indicatii?: string }
  const { data: conv } = await sb.from('conversations').select('id, participant_a_id, participant_b_id, user_id').eq('id', body.conversationId ?? '').single()
  if (!conv) return NextResponse.json({ error: 'conversația nu există' }, { status: 404 })
  const participanti = [conv.participant_a_id, conv.participant_b_id, conv.user_id].filter((x): x is string => !!x)
  const { data: oameni } = await sb.from('profiles').select('id, name, role').in('id', participanti)
  const clientul = (oameni ?? []).find(p => p.role !== 'admin')
  if (!clientul) return NextResponse.json({ error: 'Ciorna AVIC funcționează doar în conversațiile cu un client.' }, { status: 400 })

  const { data: msg } = await sb.from('private_messages').select('sender_id, content, created_at').eq('conversation_id', conv.id).order('created_at', { ascending: false }).limit(40)
  if (!msg?.length) return NextResponse.json({ error: 'Conversația nu are încă mesaje.' }, { status: 400 })
  const conversatia = [...msg].reverse().map(m => `${String(m.created_at).slice(0, 16).replace('T', ' ')} ${m.sender_id === clientul.id ? 'CLIENTUL' : 'ECHIPA'}: ${scurt(m.content, 3000)}`).join('\n')

  const ctx = await contextPentruClient(sb, clientul.id, conv.id)
  const adanc = body.adanc === true
  const model = alegeModel(adanc)
  const indicatii = typeof body.indicatii === 'string' && body.indicatii.trim() ? `\n\nIndicații de la ${eu.name || 'echipă'} pentru acest răspuns: ${body.indicatii.trim().slice(0, 2000)}` : ''
  const messages: Anthropic.MessageParam[] = [{
    role: 'user',
    content: `Conversația din aplicație cu clientul (cele mai vechi mesaje primele):\n\n${conversatia}\n\nPregătește răspunsul echipei la ultimele mesaje ale clientului.${indicatii}`,
  }]

  const r = await ruleaza({ sb, model, adanc, sistem: SISTEM, context: ctx.context, messages, atasamente: ctx.atasamente, carduri: ctx.carduri, focus: null, cuTabla: false, pornit })
  await noteazaUtilizare(sb, { userId: user.id, tip: 'mesaje', clientId: clientul.id, model, tokeni: r.tok, cost: r.cost })
  if (r.eroare && !r.propuneri.length) return NextResponse.json({ error: r.eroare }, { status: 502 })
  const p = r.propuneri.find(x => x.tip === 'raspuns')
  if (!p?.text) return NextResponse.json({ error: 'Asistentul nu a propus un răspuns. Încercați din nou sau adăugați indicații.', explicatie: r.texte.join('\n\n') }, { status: 502 })
  return NextResponse.json({
    ciorna: p.text, deVerificat: !!p.deVerificat, notaEchipa: p.notaEchipa ?? null,
    explicatie: r.texte.join('\n\n'), surse: r.surse, model,
    // costul îl vede doar proprietarul contului
    cost: esteProprietar(eu.email) ? r.cost : null,
  })
}

// app/api/stripe/webhook-suplimente/route.ts
//
// Abonamentul Pro al Cântarului suplimentelor: plată → cont Supabase → link de intrare pe email.
// Stă pe ruta lui, cu propriul endpoint în Stripe și propriul secret (STRIPE_WEBHOOK_SECRET_SUPLIMENTE),
// ca webhook-ul cărții și cel al programelor să rămână neatinse.
//
// Nu folosește tabelul stripe_events: același eveniment ajunge la toate endpoint-urile contului,
// iar o deduplicare comună ar face ca unul dintre webhook-uri să-l sară. Aici totul e idempotent
// (upsert după user_id), deci un eveniment repetat nu strică nimic.

import { NextResponse, type NextRequest } from 'next/server'
import type Stripe from 'stripe'
import { admin, planDinPret, PRODUS, stripeSuplimente, trimiteLinkDeIntrare } from '@/lib/suplimente/pro'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const signature = req.headers.get('stripe-signature')
  const secret = process.env.STRIPE_WEBHOOK_SECRET_SUPLIMENTE
  if (!signature || !secret) return NextResponse.json({ error: 'lipsește semnătura' }, { status: 400 })

  const raw = await req.text()
  let event: Stripe.Event
  try {
    event = stripeSuplimente().webhooks.constructEvent(raw, signature, secret)
  } catch (err) {
    console.error('[suplimente] semnătură invalidă:', (err as Error).message)
    return NextResponse.json({ error: 'semnătură invalidă' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await laPlata(event.data.object as Stripe.Checkout.Session)
        break
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await laSchimbare(event.data.object as Stripe.Subscription)
        break
      default:
        break
    }
  } catch (err) {
    console.error(`[suplimente] ${event.type} a eșuat:`, err)
    return NextResponse.json({ error: 'procesare eșuată' }, { status: 500 }) // Stripe reîncearcă
  }
  return NextResponse.json({ received: true })
}

async function laPlata(session: Stripe.Checkout.Session) {
  // Plățile pentru carte și programe ajung și aici. Le ignorăm tăcut.
  if (session.metadata?.produs !== PRODUS) return
  const email = session.customer_details?.email?.trim().toLowerCase() || session.customer_email?.trim().toLowerCase()
  if (!email) throw new Error(`sesiunea ${session.id} nu are email`)
  const subId = typeof session.subscription === 'string' ? session.subscription : session.subscription?.id
  if (!subId) throw new Error(`sesiunea ${session.id} nu are abonament`)

  const userId = await gasesteSauCreeaza(email)
  const sub = await stripeSuplimente().subscriptions.retrieve(subId)
  await salveaza(userId, email, sub)
  // Linkul de intrare doar pentru cine a plătit fără să fie logat. Cine era deja în cont
  // (client_reference_id pus la checkout) e intrat și nu trebuie să primească un cod pe email.
  if (!session.client_reference_id) await trimiteLinkDeIntrare(email)
}

async function laSchimbare(sub: Stripe.Subscription) {
  if (sub.metadata?.produs !== PRODUS) return
  const { data } = await admin()
    .from('suplimente_abonamente')
    .select('user_id, email')
    .eq('stripe_subscription_id', sub.id)
    .maybeSingle()
  // La „created" rândul poate să nu existe încă; checkout.session.completed îl creează.
  if (!data) return
  await salveaza(data.user_id, data.email, sub)
}

async function salveaza(userId: string, email: string, sub: Stripe.Subscription) {
  const item = sub.items?.data?.[0]
  const sfarsit = sub.status === 'trialing' && sub.trial_end ? sub.trial_end : item?.current_period_end
  const { error } = await admin().from('suplimente_abonamente').upsert(
    {
      user_id: userId,
      email,
      stripe_customer_id: typeof sub.customer === 'string' ? sub.customer : sub.customer?.id,
      stripe_subscription_id: sub.id,
      status: sub.status,
      plan: planDinPret(item?.price?.id) ?? sub.metadata?.plan ?? null,
      pana_la: sfarsit ? new Date(sfarsit * 1000).toISOString() : null,
      anulare_la_final: !!(sub.cancel_at_period_end || sub.cancel_at),
      proba_folosita: true,
      actualizat: new Date().toISOString(),
    },
    { onConflict: 'user_id' }
  )
  if (error) throw error
}

async function gasesteSauCreeaza(email: string): Promise<string> {
  const { data: existent, error } = await admin().rpc('get_user_id_by_email', { p_email: email })
  if (error) throw error
  if (existent) return existent as string
  const { data: creat, error: errCreare } = await admin().auth.admin.createUser({ email, email_confirm: true })
  if (errCreare) {
    const { data: din_nou } = await admin().rpc('get_user_id_by_email', { p_email: email })
    if (din_nou) return din_nou as string
    throw errCreare
  }
  return creat.user.id
}

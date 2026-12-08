// Deschide plata Stripe pentru abonamentul Pro al Cântarului suplimentelor.
import { NextResponse, type NextRequest } from 'next/server'
import type Stripe from 'stripe'
import { createClient } from '@/lib/supabase/server'
import { abonamentul, estePro, pretPentru, PRODUS, siteUrl, stripeSuplimente, ZILE_PROBA } from '@/lib/suplimente/pro'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  let plan = ''
  try { plan = String((await req.json())?.plan ?? '') } catch {}
  const price = pretPentru(plan)
  if (!price) {
    // Fie plan greșit, fie prețurile nu sunt încă puse în Vercel.
    const configurat = !!(process.env.STRIPE_PRICE_SUPLIMENTE_LUNAR && process.env.STRIPE_PRICE_SUPLIMENTE_ANUAL)
    return NextResponse.json({ error: configurat ? 'bad_request' : 'not_configured' }, { status: configurat ? 400 : 503 })
  }

  // Dacă omul e deja logat, legăm plata de contul lui.
  let email: string | undefined
  let userId: string | undefined
  try {
    const { data } = await createClient().auth.getUser()
    email = data.user?.email ?? undefined
    userId = data.user?.id
  } catch {}
  const ab = userId ? await abonamentul(userId) : null
  if (ab && estePro(ab)) return NextResponse.json({ error: 'already_pro' }, { status: 409 })

  const params: Stripe.Checkout.SessionCreateParams = {
    mode: 'subscription',
    line_items: [{ price, quantity: 1 }],
    locale: 'ro',
    allow_promotion_codes: true,
    // Webhook-ul cărții recunoaște eticheta asta și iese; webhook-ul suplimentelor o caută.
    metadata: { produs: PRODUS, plan },
    subscription_data: {
      metadata: { produs: PRODUS, plan },
      // Fără probă: decizia lui Alin (8 dec 2026). Gustul gratuit e căutarea automată lunară.
      // Pentru a reporni proba, puneți SUPLIMENTE_ZILE_PROBA în Vercel.
      ...(ZILE_PROBA > 0 && !ab?.proba_folosita ? { trial_period_days: ZILE_PROBA } : {}),
    },
    success_url: `${siteUrl()}/suplimente?plata=ok#verifica`,
    cancel_url: `${siteUrl()}/suplimente#preturi`,
  }
  if (ab?.stripe_customer_id) params.customer = ab.stripe_customer_id
  else if (email) params.customer_email = email
  if (userId) params.client_reference_id = userId

  try {
    const session = await stripeSuplimente().checkout.sessions.create(params)
    return NextResponse.json({ url: session.url })
  } catch (err) {
    console.error('[suplimente] checkout eșuat:', (err as Error).message)
    return NextResponse.json({ error: 'upstream_error' }, { status: 502 })
  }
}

// Gestionarea abonamentului (card, anulare, facturi) în portalul Stripe.
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { abonamentul, siteUrl, stripeSuplimente } from '@/lib/suplimente/pro'

export const dynamic = 'force-dynamic'

export async function POST() {
  const { data } = await createClient().auth.getUser()
  if (!data.user) return NextResponse.json({ error: 'login_required' }, { status: 401 })
  const ab = await abonamentul(data.user.id)
  if (!ab?.stripe_customer_id) return NextResponse.json({ error: 'no_subscription' }, { status: 404 })
  try {
    const s = await stripeSuplimente().billingPortal.sessions.create({
      customer: ab.stripe_customer_id,
      return_url: `${siteUrl()}/suplimente#verifica`,
      locale: 'ro',
    })
    return NextResponse.json({ url: s.url })
  } catch (err) {
    console.error('[suplimente] portal eșuat:', (err as Error).message)
    return NextResponse.json({ error: 'upstream_error' }, { status: 502 })
  }
}

// Starea contului pentru pagina Cântarului: logat sau nu, Pro sau nu, câte căutări gratuite mai are.
import { NextResponse, type NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { abonamentul, cheiePro, cheiGratuit, citesteContor, estePro, GRATUIT_PE_LUNA, ipDin, PRO_PE_LUNA } from '@/lib/suplimente/pro'

export const dynamic = 'force-dynamic'

async function ramase(req: NextRequest): Promise<number> {
  if (GRATUIT_PE_LUNA === 0) return 0
  try { return Math.max(0, GRATUIT_PE_LUNA - await citesteContor(cheiGratuit(ipDin(req.headers)).luna)) }
  catch { return GRATUIT_PE_LUNA }
}

export async function GET(req: NextRequest) {
  let user: { id: string; email?: string } | null = null
  try { user = (await createClient().auth.getUser()).data.user } catch {}
  if (!user) return NextResponse.json({ logat: false, pro: false, ramase: await ramase(req), gratuit: GRATUIT_PE_LUNA })
  const ab = await abonamentul(user.id).catch(() => null)
  const pro = estePro(ab)
  return NextResponse.json({
    logat: true,
    email: user.email,
    pro,
    ramase: pro ? Math.max(0, PRO_PE_LUNA - await citesteContor(cheiePro(user.id)).catch(() => 0)) : await ramase(req),
    pro_luna: PRO_PE_LUNA,
    gratuit: GRATUIT_PE_LUNA,
    status: ab?.status ?? null,
    plan: ab?.plan ?? null,
    pana_la: ab?.pana_la ?? null,
    anulare_la_final: ab?.anulare_la_final ?? false,
    client: !!ab?.stripe_customer_id,
  })
}

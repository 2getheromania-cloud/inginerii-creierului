// /api/tabla/verificare — anunță administratorul că un card așteaptă verificare.
//
// Stegulețul în sine e pus direct pe card, din interfață. Ruta asta trimite
// doar emailul, ca să nu depindă semnalul de faptul că administratorul e în
// aplicație în momentul acela. Dacă emailul pică, cardul rămâne marcat și apare
// în /admin/verificari.

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import { sendManualNotification } from '@/lib/email/resend'

export const dynamic = 'force-dynamic'

const APP_URL = 'https://app.ingineriicreierului.ro'

export async function POST(req: Request) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'neautentificat' }, { status: 401 })

  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin') {
    return NextResponse.json({ error: 'doar adminii' }, { status: 403 })
  }

  const destinatar = process.env.ADMIN_EMAIL
  if (!destinatar) {
    return NextResponse.json({ ok: true, email: 'fără ADMIN_EMAIL' })
  }
  // Administratorul care cere verificarea nu are de ce să se anunțe singur.
  if (destinatar.toLowerCase() === (user.email ?? '').toLowerCase()) {
    return NextResponse.json({ ok: true, email: 'sărit' })
  }

  let titlu = 'un card din tablă'
  let nota = ''
  try {
    const body = await req.json()
    if (typeof body?.titlu === 'string' && body.titlu.trim()) titlu = body.titlu.trim()
    if (typeof body?.nota === 'string') nota = body.nota.trim()
  } catch {
    /* mergem mai departe cu valorile implicite */
  }

  const cineCere = profile.name?.trim() || profile.email

  try {
    await sendManualNotification(
      destinatar,
      `De verificat: ${titlu}`,
      [
        `${cineCere} a marcat un card pentru verificare.`,
        '',
        `Card: ${titlu}`,
        nota ? `\nNotă:\n${nota}` : '',
        '',
        `Lista celor în așteptare: ${APP_URL}/admin/verificari`,
      ].join('\n')
    )
  } catch (e) {
    console.error('[verificare] email:', e)
    return NextResponse.json({ ok: true, email: 'eșuat' })
  }

  return NextResponse.json({ ok: true, email: 'trimis' })
}

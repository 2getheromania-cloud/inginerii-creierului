// „Ai deja Pro? Intră cu emailul." Trimite linkul de intrare doar conturilor care există.
// Răspunde la fel indiferent dacă adresa există, ca să nu se poată afla cine e client.
import { NextResponse, type NextRequest } from 'next/server'
import { trimiteLinkDeIntrare } from '@/lib/suplimente/pro'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  let email = ''
  try { email = String((await req.json())?.email ?? '').trim().toLowerCase() } catch {}
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 200) {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 })
  }
  await trimiteLinkDeIntrare(email)
  return NextResponse.json({ ok: true })
}

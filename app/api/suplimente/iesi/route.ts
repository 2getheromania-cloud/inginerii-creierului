// Ieșirea din cont de pe pagina Cântarului (șterge cookie-urile de sesiune Supabase).
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function POST() {
  try { await createClient().auth.signOut() } catch {}
  return NextResponse.json({ ok: true })
}

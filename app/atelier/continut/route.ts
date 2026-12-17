// /atelier/continut — HTML-ul atelierului, doar pentru conturile cu acces.

import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import { areAccesLaAtelier } from '@/lib/atelier/acces'
import ATELIER_HTML from '@/lib/atelier/continut'

export const dynamic = 'force-dynamic'

export async function GET(req: Request) {
  const supabase = createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/', req.url))

  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!areAccesLaAtelier(user.email, profile?.role)) {
    return NextResponse.redirect(new URL('/dashboard', req.url))
  }
  return new NextResponse(ATELIER_HTML, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Frame-Options': 'SAMEORIGIN',
    },
  })
}

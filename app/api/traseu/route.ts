// /api/traseu — bifarea unui pas din traseul unui cursant.
//
// POST  { user_id, pas_id, stare: 'facut' | 'sarit', nota? }  — bifează
// DELETE?user_id=…&pas_id=…                                    — scoate bifa
//
// Doar adminii. Traseul ține cine și când a făcut fiecare pas, pentru fiecare
// om, deci nu iese din echipă.

import { createClient as supa } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

function service() {
  return supa(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

export const dynamic = 'force-dynamic'

async function adminSau403() {
  const authClient = createClient()
  const { data: { user } } = await authClient.auth.getUser()
  if (!user) return { user: null, raspuns: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  const { data: profile } = await service().from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') {
    return { user: null, raspuns: NextResponse.json({ error: 'Forbidden' }, { status: 403 }) }
  }
  return { user, raspuns: null }
}

export async function POST(req: NextRequest) {
  const { user, raspuns } = await adminSau403()
  if (!user) return raspuns!

  const body = await req.json().catch(() => ({})) as
    { user_id?: string; pas_id?: string; stare?: string; nota?: string }

  if (!body.user_id || !body.pas_id) {
    return NextResponse.json({ error: 'user_id și pas_id sunt obligatorii' }, { status: 400 })
  }
  const stare = body.stare === 'sarit' ? 'sarit' : 'facut'

  const { data, error } = await service()
    .from('traseu_stari')
    .upsert(
      {
        user_id: body.user_id,
        pas_id: body.pas_id,
        stare,
        nota: (body.nota ?? '').trim(),
        facut_de: user.id,
        facut_la: new Date().toISOString(),
      },
      { onConflict: 'user_id,pas_id' }
    )
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data)
}

export async function DELETE(req: NextRequest) {
  const { user, raspuns } = await adminSau403()
  if (!user) return raspuns!

  const userId = req.nextUrl.searchParams.get('user_id')
  const pasId = req.nextUrl.searchParams.get('pas_id')
  if (!userId || !pasId) {
    return NextResponse.json({ error: 'user_id și pas_id sunt obligatorii' }, { status: 400 })
  }

  const { error } = await service()
    .from('traseu_stari')
    .delete()
    .eq('user_id', userId)
    .eq('pas_id', pasId)

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

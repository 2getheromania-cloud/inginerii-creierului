import { createClient, createServiceClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

// Un admin poate schimba numele afișat al oricărui administrator (inclusiv al lui).
export async function POST(request: NextRequest) {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: me } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (me?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { userId, name } = await request.json().catch(() => ({})) as { userId?: string; name?: string }
  const nume = (name ?? '').trim().replace(/\s+/g, ' ')
  if (!userId) return NextResponse.json({ error: 'userId lipsă.' }, { status: 400 })
  if (nume.length > 80) return NextResponse.json({ error: 'Numele e prea lung (maxim 80 de caractere).' }, { status: 400 })

  const service = createServiceClient()
  const { data: tinta } = await service.from('profiles').select('role').eq('id', userId).single()
  if (!tinta) return NextResponse.json({ error: 'Utilizator negăsit.' }, { status: 404 })
  if (tinta.role !== 'admin') return NextResponse.json({ error: 'Aici se pot redenumi doar administratorii.' }, { status: 400 })

  const { error } = await service.from('profiles').update({ name: nume || null }).eq('id', userId)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { poateAccesa, service } from '@/lib/chat-files'

export const dynamic = 'force-dynamic'

// Deschide un document trimis în chat, doar pentru cine are acces la conversația respectivă.
export async function GET(req: NextRequest) {
  const conv = req.nextUrl.searchParams.get('c') ?? ''
  const path = req.nextUrl.searchParams.get('p') ?? ''
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/', req.url))

  const folder = conv === 'community' ? 'community/' : `chat/${conv}/`
  if (!/^(community|[0-9a-f-]{36})$/.test(conv) || !path.startsWith(folder) || path.includes('..')) {
    return NextResponse.json({ error: 'Link invalid.' }, { status: 400 })
  }
  if (!(await poateAccesa(conv, user.id))) return NextResponse.json({ error: 'Nu aveți acces la acest document.' }, { status: 403 })

  const { data, error } = await service().storage.from('documents').createSignedUrl(path, 600)
  if (error || !data) return NextResponse.json({ error: 'Documentul nu a fost găsit.' }, { status: 404 })
  return NextResponse.redirect(data.signedUrl)
}

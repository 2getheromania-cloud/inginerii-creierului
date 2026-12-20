import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { CHAT_FILE_MAX, CHAT_FILE_TYPES, poateAccesa, service } from '@/lib/chat-files'

// Încarcă un document (PDF, Word, Excel) pentru o conversație sau pentru chatul comunității.
// Răspunde cu textul de mesaj gata de trimis: numele fișierului + linkul protejat.
export async function POST(req: NextRequest) {
  const { data: { user } } = await createClient().auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let form: FormData
  try { form = await req.formData() } catch { return NextResponse.json({ error: 'Eroare la citirea fișierului.' }, { status: 400 }) }
  const file = form.get('file') as File | null
  const conv = (form.get('conversationId') as string | null) ?? ''
  if (!file || file.size === 0) return NextResponse.json({ error: 'Niciun fișier selectat.' }, { status: 400 })
  if (file.size > CHAT_FILE_MAX) return NextResponse.json({ error: 'Fișierul depășește 10 MB.' }, { status: 400 })
  const ePdf = /\.pdf$/i.test(file.name)
  if (!CHAT_FILE_TYPES.includes(file.type) && !ePdf && !/\.(docx?|xlsx)$/i.test(file.name)) {
    return NextResponse.json({ error: 'Se pot trimite PDF, Word sau Excel (sau imagini prin același buton).' }, { status: 400 })
  }
  if (!/^(community|[0-9a-f-]{36})$/.test(conv)) return NextResponse.json({ error: 'Conversație invalidă.' }, { status: 400 })

  const acces = await poateAccesa(conv, user.id)
  if (!acces) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const sigur = file.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100)
  const folder = conv === 'community' ? 'community' : `chat/${conv}`
  const path = `${folder}/${Date.now()}_${sigur}`
  const sb = service()
  const up = await sb.storage.from('documents').upload(path, Buffer.from(await file.arrayBuffer()), {
    contentType: file.type || (ePdf ? 'application/pdf' : 'application/octet-stream'),
  })
  if (up.error) return NextResponse.json({ error: up.error.message }, { status: 500 })

  // În conversația admin–cursant documentul apare și în secțiunea Documente a cursantului.
  if (acces.owner) {
    await sb.from('documents').insert({
      user_id: acces.owner, name: file.name, file_path: path, size_bytes: file.size, uploaded_by: user.id,
    })
  }

  const origin = process.env.NEXT_PUBLIC_APP_URL || req.nextUrl.origin
  const link = `${origin}/api/chat-files/open?c=${encodeURIComponent(conv)}&p=${encodeURIComponent(path)}`
  return NextResponse.json({ content: `📄 ${file.name}\n${link}`, link, name: file.name })
}

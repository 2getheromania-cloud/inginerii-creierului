import { createClient as supa } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { waitUntil } from '@vercel/functions'

function service() {
  return supa(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

async function getDocAndCheck(docId: string, userId: string, isAdmin: boolean) {
  const { data: doc } = await service().from('documents').select('*').eq('id', docId).single()
  if (!doc) return null
  // Admins see all; cursanți see their own docs and global docs
  if (!isAdmin && doc.user_id !== userId && !doc.is_global) return null
  return doc
}

// Returns a short-lived signed URL for download
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const authClient = createClient()
  const { data: { user } } = await authClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await service().from('profiles').select('role').eq('id', user.id).single()
  const isAdmin = profile?.role === 'admin'

  const doc = await getDocAndCheck(params.id, user.id, isAdmin)
  if (!doc) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  if ((doc.file_path as string).startsWith('http')) {
    return NextResponse.json({ url: doc.file_path })
  }

  const { data, error } = await service()
    .storage
    .from('documents')
    .createSignedUrl(doc.file_path, 3600)

  if (error || !data?.signedUrl) {
    console.error('[storage] createSignedUrl failed:', error?.message, 'path:', doc.file_path)
    return NextResponse.json({ error: 'Nu s-a putut genera link-ul.' }, { status: 500 })
  }

  return NextResponse.json({ url: data.signedUrl })
}

// Toggle is_global — admin only
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const authClient = createClient()
  const { data: { user } } = await authClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await service().from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const body = await req.json().catch(() => ({})) as { is_global?: boolean }
  if (typeof body.is_global !== 'boolean') {
    return NextResponse.json({ error: 'is_global boolean required' }, { status: 400 })
  }

  const { data, error } = await service()
    .from('documents')
    .update({ is_global: body.is_global })
    .eq('id', params.id)
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  if (body.is_global) {
    waitUntil((async () => {
      try {
        const { sendPushToUser } = await import('@/lib/push')
        const docName = (data as { name?: string }).name ?? 'document'
        const { data: cursants } = await service().from('profiles').select('id').neq('role', 'admin')
        for (const c of cursants ?? []) {
          await sendPushToUser(c.id, { title: 'Bibliotecă', body: `Document nou: ${docName}`, url: '/documente' })
        }
      } catch (e) { console.error('[PUSH] distribute:', e) }
    })())
  }

  return NextResponse.json(data)
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const authClient = createClient()
  const { data: { user } } = await authClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await service().from('profiles').select('role').eq('id', user.id).single()
  const isAdmin = profile?.role === 'admin'

  const doc = await getDocAndCheck(params.id, user.id, isAdmin)
  if (!doc) return NextResponse.json({ error: 'Not found or forbidden' }, { status: 404 })

  // Versiunile vechi ale unui PFI au fiecare fișierul ei. Rândurile din
  // document_versions pleacă în cascadă odată cu documentul, dar fișierele nu —
  // le scoatem aici, altfel rămân în storage fără să le mai vadă nimeni.
  const { data: versiuni } = await service()
    .from('document_versions')
    .select('file_path')
    .eq('document_id', params.id)

  const deSters = [doc.file_path as string, ...(versiuni ?? []).map(v => v.file_path as string)]
    .filter(p => p && !p.startsWith('http'))

  if (deSters.length) await service().storage.from('documents').remove(deSters)
  const { error } = await service().from('documents').delete().eq('id', params.id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  return NextResponse.json({ ok: true })
}

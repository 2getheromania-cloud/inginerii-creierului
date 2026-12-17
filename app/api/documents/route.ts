import { createClient as supa } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'
import { waitUntil } from '@vercel/functions'

function service() {
  return supa(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

const MAX_BYTES = 10 * 1024 * 1024

export async function GET(req: NextRequest) {
  const authClient = createClient()
  const { data: { user } } = await authClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await service().from('profiles').select('role').eq('id', user.id).single()
  const isAdmin = profile?.role === 'admin'
  const targetId = req.nextUrl.searchParams.get('user_id') ?? user.id

  if (targetId !== user.id && !isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  // Cursanții văd propriile documente + cele globale; adminii văd doar user_id targetat
  const sb = service().from('documents').select('*')
  const query = !isAdmin
    ? sb.or(`user_id.eq.${targetId},is_global.eq.true`)
    : sb.eq('user_id', targetId)
  const { data, error } = await query.order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data ?? [])
}

// Accepts multipart/form-data: file + user_id
// Uses service role for storage — no RLS issues
export async function POST(req: NextRequest) {
  const authClient = createClient()
  const { data: { user } } = await authClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  let form: FormData
  try {
    form = await req.formData()
  } catch {
    return NextResponse.json({ error: 'Eroare la citirea form-data.' }, { status: 400 })
  }

  const file = form.get('file') as File | null
  const targetId = (form.get('user_id') as string | null) ?? user.id
  const isGlobalReq = form.get('is_global') === 'true'
  // PFI-ul e un document unic pe cursant: se înlocuiește, nu se adaugă.
  const estePfi = form.get('kind') === 'pfi'

  if (!file || file.size === 0) return NextResponse.json({ error: 'Niciun fișier selectat.' }, { status: 400 })
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Fișierul depășește 10 MB.' }, { status: 400 })

  const { data: profile } = await service().from('profiles').select('role').eq('id', user.id).single()
  const isAdmin = profile?.role === 'admin'
  if (targetId !== user.id && !isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  const isGlobal = isAdmin && isGlobalReq
  // Un cursant nu-și pune singur PFI-ul.
  if (estePfi && !isAdmin) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
  const filePath = `${targetId}/${Date.now()}_${safeName}`
  const bytes = await file.arrayBuffer()

  const { error: storageErr } = await service()
    .storage
    .from('documents')
    .upload(filePath, bytes, { contentType: file.type || 'application/octet-stream' })

  if (storageErr) {
    return NextResponse.json({ error: `Storage: ${storageErr.message}` }, { status: 500 })
  }

  // PFI: dacă există deja unul, rândul rămâne același — ca să nu se schimbe
  // linkul pe care îl are cursantul — iar fișierul vechi trece în istoric.
  type PfiExistent = { id: string; version: number; name: string; file_path: string; size_bytes: number | null }
  let pfiExistent: PfiExistent | null = null
  if (estePfi) {
    const { data } = await service()
      .from('documents')
      .select('id, version, name, file_path, size_bytes')
      .eq('user_id', targetId)
      .eq('kind', 'pfi')
      .maybeSingle()
    pfiExistent = (data as PfiExistent | null) ?? null
  }

  let doc: Record<string, unknown> | null = null
  let dbErr: { message: string } | null = null

  if (pfiExistent) {
    const { error: versErr } = await service().from('document_versions').insert({
      document_id: pfiExistent.id,
      version: pfiExistent.version,
      name: pfiExistent.name,
      file_path: pfiExistent.file_path,
      size_bytes: pfiExistent.size_bytes,
      replaced_by: user.id,
    })
    if (versErr) {
      await service().storage.from('documents').remove([filePath])
      return NextResponse.json({ error: `Istoric: ${versErr.message}` }, { status: 500 })
    }
    const r = await service()
      .from('documents')
      .update({
        name: file.name,
        file_path: filePath,
        size_bytes: file.size,
        uploaded_by: user.id,
        version: pfiExistent.version + 1,
        updated_at: new Date().toISOString(),
      })
      .eq('id', pfiExistent.id)
      .select()
      .single()
    doc = r.data
    dbErr = r.error
  } else {
    const r = await service()
      .from('documents')
      .insert({
        user_id: targetId,
        name: file.name,
        file_path: filePath,
        size_bytes: file.size,
        uploaded_by: user.id,
        is_global: isGlobal,
        kind: estePfi ? 'pfi' : 'general',
      })
      .select()
      .single()
    doc = r.data
    dbErr = r.error
  }

  if (dbErr) {
    // Clean up orphaned storage object
    await service().storage.from('documents').remove([filePath])
    return NextResponse.json({ error: `Baza de date: ${dbErr.message}` }, { status: 500 })
  }

  waitUntil((async () => {
    try {
      const { sendPushToUser } = await import('@/lib/push')
      if (isGlobal) {
        const { data: cursants } = await service().from('profiles').select('id').neq('role', 'admin')
        for (const c of cursants ?? []) {
          await sendPushToUser(c.id, { title: 'Bibliotecă', body: `Document nou: ${file.name}`, url: '/documente' })
        }
      } else if (targetId !== user.id) {
        await sendPushToUser(targetId, {
          title: pfiExistent ? 'PFI-ul tău a fost actualizat' : 'Document nou pentru tine',
          body: file.name,
          url: '/documente',
        })
      }
    } catch (e) { console.error('[PUSH] document:', e) }
  })())

  return NextResponse.json(doc, { status: 201 })
}

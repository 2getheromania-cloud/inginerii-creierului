// /api/documents/[id]/versiuni — versiunile înlocuite ale unui PFI.
//
// Doar pentru echipă. Cursantul vede un singur PFI, cel curent; echipa poate
// deschide ce a fost înainte, ca să vadă ce s-a schimbat între ședințe.

import { createClient as supa } from '@supabase/supabase-js'
import { createClient } from '@/lib/supabase/server'
import { NextRequest, NextResponse } from 'next/server'

function service() {
  return supa(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

export const dynamic = 'force-dynamic'

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const authClient = createClient()
  const { data: { user } } = await authClient.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { data: profile } = await service().from('profiles').select('role').eq('id', user.id).single()
  if (profile?.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const { data: versiuni, error } = await service()
    .from('document_versions')
    .select('id, version, name, size_bytes, file_path, replaced_at')
    .eq('document_id', params.id)
    .order('version', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Fiecare versiune primește un link semnat de o oră.
  const cuLink = await Promise.all(
    (versiuni ?? []).map(async v => {
      const { data } = await service().storage.from('documents').createSignedUrl(v.file_path as string, 3600)
      return {
        id: v.id,
        version: v.version,
        name: v.name,
        size_bytes: v.size_bytes,
        replaced_at: v.replaced_at,
        url: data?.signedUrl ?? null,
      }
    })
  )

  return NextResponse.json(cuLink)
}

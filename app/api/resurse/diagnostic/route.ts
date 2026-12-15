import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getFileMeta, driveConfigured } from '@/lib/drive'
import { allScopes } from '@/lib/drive-scopes'
import type { Profile } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Spune care resurse configurate NU sunt încă partajate cu contul de serviciu.
 * Fără asta, o partajare uitată se vede doar ca o căutare care nu găsește nimic —
 * adică exact ca un bug. Numai pentru admin.
 */
export async function GET() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Neautentificat' }, { status: 401 })

  const { data: profile } = await supabase
    .from('profiles').select('role').eq('id', user.id)
    .single<Pick<Profile, 'role'>>()
  if (profile?.role !== 'admin') {
    return NextResponse.json({ error: 'Doar pentru admin' }, { status: 403 })
  }

  if (!driveConfigured()) {
    return NextResponse.json({
      configured: false,
      mesaj: 'Lipsesc GOOGLE_SA_EMAIL și/sau GOOGLE_SA_PRIVATE_KEY din variabilele de mediu.',
    })
  }

  const scopes = allScopes()
  const checked = await Promise.all(scopes.map(async s => {
    try {
      const meta = await getFileMeta(s.target.id)
      return { ok: true, eticheta: s.label, tip: s.target.kind, id: s.target.id, nume: meta.name }
    } catch {
      return { ok: false, eticheta: s.label, tip: s.target.kind, id: s.target.id, nume: null }
    }
  }))

  const lipsa = checked.filter(c => !c.ok)

  return NextResponse.json({
    configured: true,
    total: checked.length,
    accesibile: checked.length - lipsa.length,
    lipsa: lipsa.map(l => ({
      eticheta: l.eticheta,
      tip: l.tip === 'folder' ? 'folder' : 'fișier',
      link: l.tip === 'folder'
        ? `https://drive.google.com/drive/folders/${l.id}`
        : `https://drive.google.com/file/d/${l.id}/view`,
    })),
    toate: checked,
  })
}

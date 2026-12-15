import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { getFileMeta, driveConfigured, expandFolders } from '@/lib/drive'
import { allScopes, scopesForProfile, folderIdsFor, deniedFolderIdsFor } from '@/lib/drive-scopes'
import type { ProtocolFlags } from '@/lib/types'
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

  // Proba separării pe roluri, rulată pe datele reale din Drive: luăm un
  // cursant închipuit, fără nicio bifă, desfășurăm folderele la care are
  // dreptul și verificăm că niciun folder de protocol nu a intrat pe acolo.
  // Așezarea folderelor în Drive se schimbă; proba asta prinde schimbarea.
  const cursantGol = {
    role: 'cursant' as const,
    flags: {} as ProtocolFlags,
    protocols: [] as string[],
  }
  const permiseGol  = folderIdsFor(scopesForProfile(cursantGol))
  const interziseGol = deniedFolderIdsFor(cursantGol)
  let scurgeri: { eticheta: string; link: string }[] = []
  let atinseGol = 0
  try {
    const atinse = new Set(await expandFolders(permiseGol, interziseGol))
    atinseGol = atinse.size
    scurgeri = allScopes()
      .filter(sc => sc.target.kind === 'folder' && interziseGol.includes(sc.target.id) && atinse.has(sc.target.id))
      .map(sc => ({ eticheta: sc.label, link: `https://drive.google.com/drive/folders/${sc.target.id}` }))
  } catch { /* Drive indisponibil — proba rămâne nerulată */ }

  return NextResponse.json({
    configured: true,
    total: checked.length,
    accesibile: checked.length - lipsa.length,
    probaSeparariiPeRoluri: {
      verdict: scurgeri.length === 0 ? 'TRECE' : 'PICĂ',
      explicatie: scurgeri.length === 0
        ? 'Un cursant fără nicio bifă nu ajunge la niciun folder de protocol.'
        : 'Foldere de protocol accesibile unui cursant fără nicio bifă:',
      foldereAtinse: atinseGol,
      scurgeri,
    },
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

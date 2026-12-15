import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { searchInFolders, searchStandaloneFiles, driveConfigured, DriveNotConfigured } from '@/lib/drive'
import { scopesForProfile, folderIdsFor, fileIdsFor, deniedFolderIdsFor } from '@/lib/drive-scopes'
import type { Profile } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const VIEWABLE = /^(application\/pdf|image\/|text\/|video\/|audio\/|application\/vnd\.google-apps\.(document|spreadsheet|presentation|drawing))/

export async function GET(req: NextRequest) {
  const term = (req.nextUrl.searchParams.get('q') ?? '').trim()

  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Neautentificat' }, { status: 401 })

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, flags, protocols, active')
    .eq('id', user.id)
    .single<Pick<Profile, 'role' | 'flags' | 'protocols' | 'active'>>()

  if (!profile) return NextResponse.json({ error: 'Profil inexistent' }, { status: 403 })
  if (profile.active === false) return NextResponse.json({ error: 'Cont inactiv' }, { status: 403 })

  const scopes = scopesForProfile(profile)
  const interzise = deniedFolderIdsFor(profile)

  if (term.length < 2) {
    return NextResponse.json({
      results: [],
      scopes: scopes.map(s => ({ key: s.key, label: s.label })),
      configured: driveConfigured(),
    })
  }

  if (!driveConfigured()) {
    return NextResponse.json(
      { error: 'Căutarea în Drive nu e configurată încă.', configured: false },
      { status: 503 },
    )
  }

  // Un fișier găsit își ia eticheta ori din folderul-părinte, ori din scope-ul lui direct.
  const byId = new Map(scopes.map(s => [s.target.id, s]))

  try {
    const [inFolders, standalone] = await Promise.all([
      searchInFolders(term, folderIdsFor(scopes), 40, interzise),
      searchStandaloneFiles(term, fileIdsFor(scopes)),
    ])

    const seen = new Set<string>()
    const files = [...standalone, ...inFolders].filter(f => !seen.has(f.id) && seen.add(f.id))

    const results = files.map(f => {
      const own = byId.get(f.id)
      const parentScope = own ?? (f.parents ?? []).map(p => byId.get(p)).find(Boolean)
      return {
        id: f.id,
        name: f.name,
        mimeType: f.mimeType,
        modifiedTime: f.modifiedTime ?? null,
        size: f.size ? Number(f.size) : null,
        section: parentScope?.label ?? null,
        viewable: VIEWABLE.test(f.mimeType),
      }
    })

    return NextResponse.json({ results, configured: true })
  } catch (err) {
    if (err instanceof DriveNotConfigured) {
      return NextResponse.json({ error: err.message, configured: false }, { status: 503 })
    }
    console.error('[resurse/cauta]', err)
    return NextResponse.json({ error: 'Căutarea a eșuat. Încearcă din nou.' }, { status: 502 })
  }
}

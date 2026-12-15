import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import {
  getFileMeta, fileIsUnder, fetchFileContent,
  servedMimeType, servedFileName, driveConfigured,
} from '@/lib/drive'
import { scopesForProfile, folderIdsFor, fileIdsFor, deniedFolderIdsFor } from '@/lib/drive-scopes'
import type { Profile } from '@/lib/types'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Servește conținutul unui fișier din Drive prin aplicație.
 *
 * Controlul accesului e al platformei, nu al partajărilor din Drive: verificăm
 * întâi că omul e autentificat și activ, apoi că fișierul chiar se află sub un
 * folder la care are dreptul. Fără verificarea a doua, un id ghicit ar deschide
 * orice fișier pe care contul de serviciu îl vede.
 */
export async function GET(req: NextRequest, ctx: { params: { id: string } }) {
  const { id } = ctx.params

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
  if (!driveConfigured()) return NextResponse.json({ error: 'Drive neconfigurat' }, { status: 503 })

  const scopes = scopesForProfile(profile)
  const allowedFolders = folderIdsFor(scopes)
  const allowedFiles = new Set(fileIdsFor(scopes))
  const interzise = deniedFolderIdsFor(profile)

  try {
    // Ori e un fișier răzleț la care are dreptul, ori stă sub un folder permis.
    if (!allowedFiles.has(id) && !(await fileIsUnder(id, allowedFolders, interzise))) {
      return NextResponse.json({ error: 'Fișierul nu face parte din resursele tale.' }, { status: 403 })
    }

    const meta = await getFileMeta(id)
    const upstream = await fetchFileContent(meta)
    if (!upstream.ok || !upstream.body) {
      console.error('[resurse/fisier]', id, upstream.status, await upstream.text().catch(() => ''))
      return NextResponse.json({ error: 'Fișierul nu a putut fi citit.' }, { status: 502 })
    }

    const download = req.nextUrl.searchParams.get('descarca') === '1'
    const name = servedFileName(meta)

    return new NextResponse(upstream.body, {
      headers: {
        'Content-Type': servedMimeType(meta),
        'Content-Disposition':
          `${download ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(name)}`,
        'Cache-Control': 'private, max-age=300',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    })
  } catch (err) {
    console.error('[resurse/fisier]', err)
    return NextResponse.json({ error: 'Fișierul nu a putut fi citit.' }, { status: 502 })
  }
}

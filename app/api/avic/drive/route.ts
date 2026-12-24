// /api/avic/drive — copiază materialele de program din Drive în biblioteca Asistentului Virtual IC.
// Doar adminii. Pasul 1 („lista”) găsește fișierele; pasul 2 („copiaza”) le copiază, câteva odată,
// în bucket-ul privat „avic”. Textul îl extrage apoi scriptul de import (PDF, Word) sau e deja text (Google Docs).
//
// Sursele sunt exact materialele pe care programul le dă deja cursanților: secțiunile din
// lib/curs-microbiom.ts și dreptul de acces din lib/drive-scopes.ts. Nimic altceva din Drive.

import { NextResponse } from 'next/server'
import { createClient, createServiceClient } from '@/lib/supabase/server'
import { driveGetRaw, driveJsonRaw, getFileMeta, type DriveFile } from '@/lib/drive'
import { allScopes, folderIdFromUrl, fileIdFromUrl } from '@/lib/drive-scopes'
import { SECTIUNI, PSIHOLOGIE, BONUS, PERSONALIZARI, type Sectiune } from '@/lib/curs-microbiom'

export const dynamic = 'force-dynamic'
export const maxDuration = 180

const GDOC = 'application/vnd.google-apps.document'
const GSLIDES = 'application/vnd.google-apps.presentation'
const GSHEET = 'application/vnd.google-apps.spreadsheet'
const FOLDER = 'application/vnd.google-apps.folder'
const ACCEPTATE = new Set([
  GDOC, GSLIDES, GSHEET, 'application/pdf', 'text/plain', 'text/markdown',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword',
])
const MAX_BYTES = 40 * 1024 * 1024
// înregistrările lunare sunt video; nu are rost să le parcurgem
const SARIM_FOLDERE = new Set(['1ZoA5fULuH0tMcSousbFC0aBxI0jr413R'])

interface Radacina { tip: 'folder' | 'file' | 'web'; id: string; eticheta: string }

function radacini(): Radacina[] {
  const out: Radacina[] = []
  const adauga = (url: string | undefined, eticheta: string) => {
    if (!url) return
    const f = folderIdFromUrl(url)
    const d = f ? null : fileIdFromUrl(url)
    if (f) out.push({ tip: 'folder', id: f, eticheta })
    else if (d) out.push({ tip: 'file', id: d, eticheta })
    else if (/^https:\/\/ingineriicreierului\.ro\/wp-content\/uploads\/.+\.pdf$/i.test(url)) out.push({ tip: 'web', id: url, eticheta })
  }
  const sectiuni: Sectiune[] = [...SECTIUNI, PSIHOLOGIE, BONUS]
  for (const s of sectiuni) for (const g of s.grupuri) for (const m of g.materiale) adauga(m.url, `Program 6 luni · ${s.titlu}`)
  for (const p of PERSONALIZARI) for (const m of p.materiale) adauga(m.url, `Protocol ${p.titlu}`)
  for (const sc of allScopes()) {
    if (sc.target.kind === 'folder') out.push({ tip: 'folder', id: sc.target.id, eticheta: sc.label })
    else out.push({ tip: 'file', id: sc.target.id, eticheta: sc.label })
  }
  const vazut = new Set<string>()
  return out.filter(r => !SARIM_FOLDERE.has(r.id) && !vazut.has(r.id) && !!vazut.add(r.id))
}

async function fisiereDinFolder(root: string): Promise<DriveFile[]> {
  const fisiere: DriveFile[] = []
  const vazute = new Set([root])
  let frontiera = [root]
  while (frontiera.length) {
    const urm: string[] = []
    for (const id of frontiera) {
      let pageToken: string | undefined
      do {
        const params: Record<string, string> = {
          q: `'${id}' in parents and trashed = false`,
          fields: 'nextPageToken, files(id,name,mimeType,modifiedTime,size)',
          pageSize: '1000', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
        }
        if (pageToken) params.pageToken = pageToken
        const data = await driveJsonRaw<{ files: DriveFile[]; nextPageToken?: string }>('/files', params)
        for (const f of data.files ?? []) {
          if (f.mimeType === FOLDER) {
            if (!vazute.has(f.id) && !SARIM_FOLDERE.has(f.id)) { vazute.add(f.id); urm.push(f.id) }
          } else fisiere.push(f)
        }
        pageToken = data.nextPageToken
      } while (pageToken)
    }
    frontiera = urm
  }
  return fisiere
}

async function esteAdmin() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return false
  const sb = createServiceClient()
  const { data } = await sb.from('profiles').select('role').eq('id', user.id).single()
  return data?.role === 'admin'
}

export async function POST(req: Request) {
  if (!(await esteAdmin())) return NextResponse.json({ error: 'doar adminii' }, { status: 403 })
  const sb = createServiceClient()
  const body = await req.json().catch(() => ({})) as { actiune?: string; n?: number }

  if (body.actiune === 'lista') {
    const rad = radacini()
    const gasite = new Map<string, { f: DriveFile; eticheta: string }>()
    const web: Radacina[] = []
    const erori: string[] = []
    for (const r of rad) {
      try {
        if (r.tip === 'web') { web.push(r); continue }
        if (r.tip === 'folder') {
          for (const f of await fisiereDinFolder(r.id)) if (!gasite.has(f.id)) gasite.set(f.id, { f, eticheta: r.eticheta })
        } else {
          const f = await getFileMeta(r.id)
          if (f.mimeType === FOLDER) {
            for (const x of await fisiereDinFolder(r.id)) if (!gasite.has(x.id)) gasite.set(x.id, { f: x, eticheta: r.eticheta })
          } else if (!gasite.has(f.id)) gasite.set(f.id, { f, eticheta: r.eticheta })
        }
      } catch (e) {
        erori.push(`${r.eticheta}: ${e instanceof Error ? e.message.slice(0, 120) : 'eroare'}`)
      }
    }

    const { data: existente } = await sb.from('avic_docs').select('drive_id, modificat, stare').eq('sursa', 'drive')
    const dupaId = new Map((existente ?? []).map(d => [d.drive_id, d]))
    const randuri: Record<string, unknown>[] = []
    let sarite = 0
    for (const { f, eticheta } of Array.from(gasite.values())) {
      const acceptat = ACCEPTATE.has(f.mimeType) && Number(f.size ?? 0) <= MAX_BYTES
      const vechi = dupaId.get(f.id)
      if (vechi && vechi.stare === 'gata' && vechi.modificat && f.modifiedTime && new Date(vechi.modificat) >= new Date(f.modifiedTime)) continue
      if (!acceptat) sarite++
      randuri.push({
        drive_id: f.id, titlu: f.name, sursa: 'drive', categorie: eticheta, mime: f.mimeType,
        url: `https://drive.google.com/file/d/${f.id}/view`, modificat: f.modifiedTime ?? null,
        stare: acceptat ? 'de_copiat' : 'sarit',
        nota: acceptat ? null : (ACCEPTATE.has(f.mimeType) ? 'prea mare' : `tip neacceptat (${f.mimeType})`),
      })
    }
    for (const w of web) {
      randuri.push({ drive_id: `web:${w.id}`, titlu: decodeURIComponent(w.id.split('/').pop() ?? w.id).replace(/[-_]+/g, ' ').replace(/\.pdf$/i, ''), sursa: 'drive', categorie: w.eticheta, mime: 'application/pdf', url: w.id, stare: 'de_copiat' })
    }
    for (let i = 0; i < randuri.length; i += 200) {
      const { error } = await sb.from('avic_docs').upsert(randuri.slice(i, i + 200), { onConflict: 'drive_id' })
      if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    }
    return NextResponse.json({ radacini: rad.length, fisiere: gasite.size, web: web.length, noi_sau_modificate: randuri.length, sarite, erori })
  }

  if (body.actiune === 'copiaza') {
    const n = Math.min(Math.max(Number(body.n) || 6, 1), 15)
    const { data: lot } = await sb.from('avic_docs').select('id, drive_id, mime, url, titlu').eq('stare', 'de_copiat').limit(n)
    const rezultat: string[] = []
    for (const d of lot ?? []) {
      try {
        let res: Response
        let ext: string
        if (d.drive_id.startsWith('web:')) { res = await fetch(d.url); ext = 'pdf' }
        else if (d.mime === GDOC || d.mime === GSLIDES) { res = await driveGetRaw(`/files/${d.drive_id}/export`, { mimeType: 'text/plain' }); ext = 'txt' }
        else if (d.mime === GSHEET) { res = await driveGetRaw(`/files/${d.drive_id}/export`, { mimeType: 'text/csv' }); ext = 'csv' }
        else {
          res = await driveGetRaw(`/files/${d.drive_id}`, { alt: 'media', supportsAllDrives: 'true' })
          ext = d.mime === 'application/pdf' ? 'pdf' : d.mime === 'application/msword' ? 'doc' : d.mime.includes('wordprocessingml') ? 'docx' : 'txt'
        }
        if (!res.ok) throw new Error(`descărcare ${res.status}`)
        const buf = Buffer.from(await res.arrayBuffer())
        const cale = `drive/${d.id}.${ext}`
        const { error } = await sb.storage.from('avic').upload(cale, buf, { upsert: true, contentType: ext === 'pdf' ? 'application/pdf' : 'application/octet-stream' })
        if (error) throw new Error(error.message)
        await sb.from('avic_docs').update({ stare: 'copiat', storage_path: cale, nota: null, updated_at: new Date().toISOString() }).eq('id', d.id)
        rezultat.push(`✓ ${d.titlu}`)
      } catch (e) {
        await sb.from('avic_docs').update({ stare: 'eroare', nota: e instanceof Error ? e.message.slice(0, 200) : 'eroare' }).eq('id', d.id)
        rezultat.push(`✗ ${d.titlu}`)
      }
    }
    const { count } = await sb.from('avic_docs').select('id', { count: 'exact', head: true }).eq('stare', 'de_copiat')
    return NextResponse.json({ copiate: rezultat, ramase: count ?? 0 })
  }

  return NextResponse.json({ error: 'acțiune necunoscută' }, { status: 400 })
}

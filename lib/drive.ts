import crypto from 'crypto'

/**
 * Acces la Google Drive printr-un cont de serviciu, fără dependințe noi.
 *
 * Variabile de mediu necesare:
 *   GOOGLE_SA_EMAIL        — adresa contului de serviciu (…@….iam.gserviceaccount.com)
 *   GOOGLE_SA_PRIVATE_KEY  — cheia privată din fișierul JSON, cu \n literal
 *
 * Folderele de program trebuie partajate (Viewer) cu adresa contului de serviciu.
 * Aplicația citește cu drepturile acelui cont, nu cu ale cursantului — de aceea
 * fișierele se servesc prin /api/resurse/fisier/[id], niciodată prin link Drive.
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const DRIVE = 'https://www.googleapis.com/drive/v3'
const SCOPE = 'https://www.googleapis.com/auth/drive.readonly'

export class DriveNotConfigured extends Error {
  constructor() {
    super('Contul de serviciu Google nu e configurat (GOOGLE_SA_EMAIL / GOOGLE_SA_PRIVATE_KEY).')
    this.name = 'DriveNotConfigured'
  }
}

export function driveConfigured(): boolean {
  return Boolean(process.env.GOOGLE_SA_EMAIL && process.env.GOOGLE_SA_PRIVATE_KEY)
}

function b64url(input: Buffer | string): string {
  return Buffer.from(input).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

let cachedToken: { value: string; expiresAt: number } | null = null

async function getAccessToken(): Promise<string> {
  if (!driveConfigured()) throw new DriveNotConfigured()
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value

  const email = process.env.GOOGLE_SA_EMAIL!
  const key = process.env.GOOGLE_SA_PRIVATE_KEY!.replace(/\\n/g, '\n')
  const now = Math.floor(Date.now() / 1000)

  const header = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = b64url(JSON.stringify({
    iss: email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600,
  }))
  const signature = b64url(
    crypto.createSign('RSA-SHA256').update(`${header}.${claims}`).sign(key)
  )

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${signature}`,
    }),
  })
  if (!res.ok) throw new Error(`Google a refuzat autentificarea (${res.status}): ${await res.text()}`)

  const json = await res.json() as { access_token: string; expires_in: number }
  cachedToken = { value: json.access_token, expiresAt: Date.now() + json.expires_in * 1000 }
  return json.access_token
}

async function driveGet(path: string, params: Record<string, string>): Promise<Response> {
  const token = await getAccessToken()
  const url = `${DRIVE}${path}?${new URLSearchParams(params)}`
  return fetch(url, { headers: { Authorization: `Bearer ${token}` } })
}

async function driveJson<T>(path: string, params: Record<string, string>): Promise<T> {
  const res = await driveGet(path, params)
  if (!res.ok) throw new Error(`Drive ${path} a răspuns ${res.status}: ${await res.text()}`)
  return res.json() as Promise<T>
}

export interface DriveFile {
  id: string
  name: string
  mimeType: string
  modifiedTime?: string
  size?: string
  parents?: string[]
}

/** Toate subfolderele (recursiv) ale rădăcinilor date, plus rădăcinile. */
async function listDescendantFolders(roots: string[], interzise: Set<string>): Promise<string[]> {
  const porniri = roots.filter(id => !interzise.has(id))
  const seen = new Set(porniri)
  let frontier = [...porniri]

  while (frontier.length) {
    const next: string[] = []
    for (const chunk of chunked(frontier, 25)) {
      const q = [
        "mimeType = 'application/vnd.google-apps.folder'",
        'trashed = false',
        `(${chunk.map(id => `'${id}' in parents`).join(' or ')})`,
      ].join(' and ')
      const data = await driveJson<{ files: DriveFile[] }>('/files', {
        q, fields: 'files(id)', pageSize: '1000',
        supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
      })
      for (const f of data.files ?? []) {
        // Un folder interzis oprește drumul aici: nici el, nici ce e sub el.
        if (interzise.has(f.id)) continue
        if (!seen.has(f.id)) { seen.add(f.id); next.push(f.id) }
      }
    }
    frontier = next
  }
  return Array.from(seen)
}

function chunked<T>(arr: T[], size: number): T[][] {
  const out: T[][] = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

/** Arborele de foldere se schimbă rar; îl ținem 10 minute ca să nu plătim zeci de apeluri la fiecare tastă. */
const folderCache = new Map<string, { ids: string[]; expiresAt: number }>()

/**
 * Folderele căutabile: rădăcinile date plus tot ce e sub ele, mai puțin
 * subarborii din `interzise`.
 *
 * Fără lista a doua, un folder general care are înăuntru un folder de protocol
 * (cum e „Protocoale bonus", care conține SIBO, Infecții și Rezistența la
 * insulină) ar da protocoalele tuturor, oricât de strâns ar fi scris dreptul în
 * drive-scopes. Interdicția bate permisiunea: dacă un folder e interzis,
 * degeaba e părintele lui permis.
 */
export async function expandFolders(roots: string[], interzise: string[] = []): Promise<string[]> {
  const nu = new Set(interzise)
  const key = `${[...roots].sort().join(',')}|${Array.from(nu).sort().join(',')}`
  const hit = folderCache.get(key)
  if (hit && hit.expiresAt > Date.now()) return hit.ids
  const ids = await listDescendantFolders(roots, nu)
  folderCache.set(key, { ids, expiresAt: Date.now() + 10 * 60_000 })
  return ids
}

/** Caută fișiere după text, numai în folderele date și în subfolderele lor. */
export async function searchInFolders(
  term: string,
  roots: string[],
  limit = 40,
  interzise: string[] = [],
): Promise<DriveFile[]> {
  if (!term.trim() || !roots.length) return []
  const folders = await expandFolders(roots, interzise)
  const safe = term.replace(/\\/g, '\\\\').replace(/'/g, "\\'")

  const results = new Map<string, DriveFile>()
  for (const chunk of chunked(folders, 25)) {
    const q = [
      `(name contains '${safe}' or fullText contains '${safe}')`,
      "mimeType != 'application/vnd.google-apps.folder'",
      'trashed = false',
      `(${chunk.map(id => `'${id}' in parents`).join(' or ')})`,
    ].join(' and ')
    const data = await driveJson<{ files: DriveFile[] }>('/files', {
      q,
      fields: 'files(id,name,mimeType,modifiedTime,size,parents)',
      pageSize: String(Math.min(limit, 100)),
      orderBy: 'modifiedTime desc',
      supportsAllDrives: 'true', includeItemsFromAllDrives: 'true',
    })
    for (const f of data.files ?? []) results.set(f.id, f)
    if (results.size >= limit) break
  }
  return Array.from(results.values()).slice(0, limit)
}

/** Compară fără diacritice și fără majuscule — „tiroida" trebuie să găsească „Tiroidă". */
export function fold(s: string): string {
  return s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

const metaCache = new Map<string, { file: DriveFile; expiresAt: number }>()
const textCache = new Map<string, { text: string; expiresAt: number }>()

const TEXT_EXPORTABLE = new Set([
  'application/vnd.google-apps.document',
  'application/vnd.google-apps.presentation',
])

/** Textul unui document nativ Google, pentru căutarea în fișierele răzlețe. Gol pentru PDF, video, audio. */
async function getFileText(file: DriveFile): Promise<string> {
  if (!TEXT_EXPORTABLE.has(file.mimeType)) return ''
  const hit = textCache.get(file.id)
  if (hit && hit.expiresAt > Date.now()) return hit.text
  try {
    const res = await driveGet(`/files/${encodeURIComponent(file.id)}/export`, { mimeType: 'text/plain' })
    const text = res.ok ? await res.text() : ''
    textCache.set(file.id, { text, expiresAt: Date.now() + 10 * 60_000 })
    return text
  } catch {
    return ''
  }
}

async function cachedMeta(id: string): Promise<DriveFile | null> {
  const hit = metaCache.get(id)
  if (hit && hit.expiresAt > Date.now()) return hit.file
  try {
    const file = await getFileMeta(id)
    metaCache.set(id, { file, expiresAt: Date.now() + 10 * 60_000 })
    return file
  } catch {
    return null
  }
}

/**
 * Caută printre fișierele care nu stau într-un folder de program — protocolul
 * Tiroidă, Testele, ghidurile de antrenament. Drive nu poate filtra o listă de
 * id-uri într-o interogare, așa că le luăm pe rând (din cache) și potrivim noi:
 * după nume pentru orice, și după conținut pentru documentele native Google.
 */
export async function searchStandaloneFiles(term: string, fileIds: string[]): Promise<DriveFile[]> {
  if (!term.trim() || !fileIds.length) return []
  const needle = fold(term.trim())

  const files = await Promise.all(fileIds.map(cachedMeta))
  const out: DriveFile[] = []

  for (const f of files) {
    if (!f) continue
    if (fold(f.name).includes(needle)) { out.push(f); continue }
    const text = await getFileText(f)
    if (text && fold(text).includes(needle)) out.push(f)
  }
  return out
}

export async function getFileMeta(id: string): Promise<DriveFile> {
  return driveJson<DriveFile>(`/files/${encodeURIComponent(id)}`, {
    fields: 'id,name,mimeType,modifiedTime,size,parents',
    supportsAllDrives: 'true',
  })
}

/**
 * Verifică dacă fișierul chiar se află sub unul dintre folderele permise.
 * Fără asta, oricine ar putea cere orice id de fișier pe care contul de
 * serviciu îl vede — inclusiv din afara programelor.
 */
export async function fileIsUnder(
  fileId: string,
  roots: string[],
  interzise: string[] = [],
): Promise<boolean> {
  const nu = new Set(interzise)
  const allowed = new Set(await expandFolders(roots, interzise))
  const visited = new Set<string>()
  let frontier = [fileId]

  for (let depth = 0; depth < 12 && frontier.length; depth++) {
    const parents: string[] = []
    for (const id of frontier) {
      if (visited.has(id)) continue
      visited.add(id)
      // Drumul care trece printr-un folder interzis nu mai duce nicăieri, chiar
      // dacă mai sus de el stă un folder permis.
      if (nu.has(id)) continue
      if (allowed.has(id)) return true
      try {
        const meta = await getFileMeta(id)
        for (const p of meta.parents ?? []) {
          if (nu.has(p)) continue
          if (allowed.has(p)) return true
          parents.push(p)
        }
      } catch { /* fișier inaccesibil — îl tratăm ca nepermis */ }
    }
    frontier = parents
  }
  return false
}

const GOOGLE_NATIVE: Record<string, string> = {
  'application/vnd.google-apps.document':     'application/pdf',
  'application/vnd.google-apps.spreadsheet':  'application/pdf',
  'application/vnd.google-apps.presentation': 'application/pdf',
  'application/vnd.google-apps.drawing':      'application/pdf',
}

/** Conținutul fișierului. Documentele native Google ies ca PDF, ca să se poată vedea în pagină. */
export async function fetchFileContent(file: DriveFile): Promise<Response> {
  const exportAs = GOOGLE_NATIVE[file.mimeType]
  if (exportAs) {
    return driveGet(`/files/${encodeURIComponent(file.id)}/export`, { mimeType: exportAs })
  }
  return driveGet(`/files/${encodeURIComponent(file.id)}`, {
    alt: 'media', supportsAllDrives: 'true',
  })
}

export function servedMimeType(file: DriveFile): string {
  return GOOGLE_NATIVE[file.mimeType] ?? file.mimeType
}

export function servedFileName(file: DriveFile): string {
  return GOOGLE_NATIVE[file.mimeType] && !/\.pdf$/i.test(file.name)
    ? `${file.name}.pdf`
    : file.name
}


// Pentru importul bibliotecii Asistentului Virtual IC (doar rute de admin)
export const driveGetRaw = driveGet
export const driveJsonRaw = driveJson

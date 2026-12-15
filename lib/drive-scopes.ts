import type { Profile, ProtocolFlags } from './types'
import {
  PHASE_RECIPE_CONFIGS,
  PROTOCOL_LINKS,
  PROTOCOL_LABELS,
  GENERAL_MATERIALS,
} from './program'

/**
 * Ce resurse din Drive sunt căutabile și de către cine.
 *
 * Sursa adevărului rămâne lib/program.ts — aici doar extragem id-urile din
 * linkurile care există deja acolo, ca să nu avem două liste care se despart
 * în timp. O resursă nouă se adaugă în program.ts și apare automat în căutare.
 *
 * Un scope e ori un FOLDER (se caută recursiv, cu tot cu conținutul fișierelor),
 * ori un FIȘIER răzleț — protocolul Tiroidă, Testele, ghidurile de antrenament,
 * care stau direct în Drive, fără folder de program în jurul lor. Fără cazul
 * ăsta al doilea, materialele alea n-ar fi găsite niciodată.
 */

export type ScopeVisibility =
  | { kind: 'all' }
  | { kind: 'protocol'; protocol: keyof ProtocolFlags }
  | { kind: 'admin' }

export interface DriveScope {
  key: string
  label: string
  target: { kind: 'folder' | 'file'; id: string }
  visibility: ScopeVisibility
}

export function folderIdFromUrl(url: string): string | null {
  const m = url.match(/\/folders\/([A-Za-z0-9_-]{10,})/)
  if (!m) return null
  return /^[A-Z_]+$/.test(m[1]) ? null : m[1]   // ignoră marcajele gen SIBO_FOLDER_ID
}

export function fileIdFromUrl(url: string): string | null {
  const m = url.match(/\/(?:document|spreadsheets|presentation|file)\/d\/([A-Za-z0-9_-]{10,})/)
  return m ? m[1] : null
}

function push(out: DriveScope[], key: string, label: string, url: string, visibility: ScopeVisibility) {
  const folderId = folderIdFromUrl(url)
  const fileId = folderId ? null : fileIdFromUrl(url)
  const target = folderId
    ? { kind: 'folder' as const, id: folderId }
    : fileId ? { kind: 'file' as const, id: fileId } : null
  if (!target) return
  if (out.some(s => s.target.id === target.id)) return
  out.push({ key, label, target, visibility })
}

/**
 * Materiale care nu au un link în program.ts.
 * Rezistența la insulină are acum folder propriu, dar fișierele vechi n-au putut
 * fi mutate în el (Drive nu permite mutarea prin conector), așa că până sunt
 * trase acolo manual le enumerăm aici, ca să fie totuși găsite.
 */
const EXTRA_SCOPES: DriveScope[] = [
  { key: 'bonus', label: 'Protocoale bonus',
    target: { kind: 'folder', id: '1ErbCf36lsSfU8scnRN-HlX7uDNqfx5Ka' }, visibility: { kind: 'all' } },

  { key: 'insulina:plan', label: 'Protocol Rezistență la insulină',
    target: { kind: 'file', id: '1OviXXe2eYsdCIw7XQKzk6U1pIKT58FVC' },
    visibility: { kind: 'protocol', protocol: 'rezistenta_insulina' } },
  { key: 'insulina:ghid', label: 'Protocol Rezistență la insulină',
    target: { kind: 'file', id: '1qZc3Iok6hZ42IVfISnGbUz95Ye6Wn8sE' },
    visibility: { kind: 'protocol', protocol: 'rezistenta_insulina' } },
  { key: 'insulina:audio', label: 'Protocol Rezistență la insulină',
    target: { kind: 'file', id: '1WM27JZ2lztIhzTJx4m5L1E-L5r18cWxP' },
    visibility: { kind: 'protocol', protocol: 'rezistenta_insulina' } },
]

export function allScopes(): DriveScope[] {
  const out: DriveScope[] = []

  for (const [phase, cfg] of Object.entries(PHASE_RECIPE_CONFIGS)) {
    if (cfg.kind === 'single') {
      push(out, `faza:${phase}`, cfg.label ?? `Rețete — ${phase}`, cfg.url, { kind: 'all' })
    } else {
      push(out, `faza:${phase}:veg`, `Rețete vegetariene — ${phase}`, cfg.vegetarian, { kind: 'all' })
      push(out, `faza:${phase}:omn`, `Rețete omnivore — ${phase}`, cfg.omnivor, { kind: 'all' })
    }
  }

  for (const [protocol, url] of Object.entries(PROTOCOL_LINKS)) {
    const p = protocol as keyof ProtocolFlags
    push(out, `protocol:${p}`, `Protocol ${PROTOCOL_LABELS[p]}`, url, { kind: 'protocol', protocol: p })
  }

  for (const m of GENERAL_MATERIALS) {
    push(out, `general:${m.title}`, m.title, m.url, { kind: 'all' })
  }

  out.push(...EXTRA_SCOPES.filter(s => !out.some(o => o.target.id === s.target.id)))
  return out
}

export function scopesForProfile(profile: Pick<Profile, 'role' | 'flags' | 'protocols'>): DriveScope[] {
  if (profile.role === 'admin') return allScopes()

  const flags = profile.flags ?? ({} as ProtocolFlags)
  const named = new Set((profile.protocols ?? []).map(p => String(p).toLowerCase()))

  return allScopes().filter(scope => {
    switch (scope.visibility.kind) {
      case 'all': return true
      case 'admin': return false
      case 'protocol': {
        const p = scope.visibility.protocol
        return Boolean(flags[p]) || named.has(p) || named.has(PROTOCOL_LABELS[p].toLowerCase())
      }
    }
  })
}

/**
 * Folderele pe care profilul ăsta NU are voie să le vadă.
 *
 * Nu e același lucru cu „ce nu i-am dat": un folder de protocol poate sta
 * înăuntrul unui folder general — „Protocoale bonus" conține chiar acum SIBO,
 * Infecții și Rezistența la insulină — iar căutarea coboară recursiv. Fără
 * lista asta, dreptul scris aici ar fi anulat de felul în care sunt așezate
 * folderele în Drive, și s-ar schimba din nou de fiecare dată când cineva mută
 * un folder. Așa, interdicția e explicită și ține indiferent de așezare.
 */
export function deniedFolderIdsFor(
  profile: Pick<Profile, 'role' | 'flags' | 'protocols'>,
): string[] {
  const permise = new Set(folderIdsFor(scopesForProfile(profile)))
  return allScopes()
    .filter(s => s.target.kind === 'folder' && !permise.has(s.target.id))
    .map(s => s.target.id)
}

export function folderIdsFor(scopes: DriveScope[]): string[] {
  return scopes.filter(s => s.target.kind === 'folder').map(s => s.target.id)
}

export function fileIdsFor(scopes: DriveScope[]): string[] {
  return scopes.filter(s => s.target.kind === 'file').map(s => s.target.id)
}

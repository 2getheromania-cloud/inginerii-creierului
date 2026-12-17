export interface TBoard { id: string; name: string; position: number }
export interface TList {
  id: string; board_id: string; name: string; position: number
  profile_id: string | null; archived: boolean
}
export interface TLabel { id: string; board_id: string; name: string; color: string }
export type StareVerificare = 'none' | 'pending' | 'done'

export interface TCard {
  id: string; list_id: string; title: string; description: string; position: number
  due: string | null; due_done: boolean; label_ids: string[]; assignee_id: string | null
  archived: boolean; trello_url: string | null; created_at: string; updated_at: string
  /** Stegulețul de verificare: cine a cerut-o, ce a întrebat, ce s-a răspuns. */
  review_state: StareVerificare
  review_note: string
  review_requested_by: string | null
  review_requested_at: string | null
  review_reply: string
  reviewed_by: string | null
  reviewed_at: string | null
}
export interface TChecklistItem { id: string; card_id: string; text: string; done: boolean; position: number }
export interface TComment { id: string; card_id: string; author_id: string | null; body: string; created_at: string }
export interface TAttachment {
  id: string; card_id: string; name: string; url: string | null; storage_path: string | null
  mime: string | null; bytes: number | null; created_at: string
}
export interface Persoana { id: string; name: string | null; email: string }

export const CULORI: Record<string, { bg: string; text: string; nume: string }> = {
  green:  { bg: 'bg-emerald-500', text: 'text-white', nume: 'Verde' },
  yellow: { bg: 'bg-amber-400',   text: 'text-gray-900', nume: 'Galben' },
  orange: { bg: 'bg-orange-500',  text: 'text-white', nume: 'Portocaliu' },
  red:    { bg: 'bg-rose-500',    text: 'text-white', nume: 'Roșu' },
  purple: { bg: 'bg-violet-500',  text: 'text-white', nume: 'Mov' },
  blue:   { bg: 'bg-sky-500',     text: 'text-white', nume: 'Albastru' },
  gray:   { bg: 'bg-gray-400',    text: 'text-white', nume: 'Gri' },
}

/** Poziția dintre doi vecini (null = capăt). */
export function pozitieIntre(inainte: number | null, dupa: number | null): number {
  if (inainte === null && dupa === null) return 1024
  if (inainte === null) return (dupa as number) - 1024
  if (dupa === null) return inainte + 1024
  return (inainte + dupa) / 2
}

export function numePersoana(p?: Persoana | null) {
  return p ? (p.name?.trim() || p.email) : ''
}

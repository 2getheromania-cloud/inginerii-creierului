import { createClient as supa } from '@supabase/supabase-js'

// PDF-urile (și alte documente) trimise în conversații stau în bucket-ul PRIVAT „documents”:
//   chat/<conversationId>/...   — conversații private (doar participanții și adminii)
//   community/...               — chatul comunității (orice membru logat și activ)
// Se deschid doar prin /api/chat-files/open, care verifică accesul și dă un link semnat de 10 minute.

export const CHAT_FILE_MAX = 10 * 1024 * 1024
export const CHAT_FILE_TYPES = [
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]
export const CHAT_FILE_ACCEPT = '.pdf,.doc,.docx,.xlsx,application/pdf'

export function service() {
  return supa(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

/** null = fără acces; altfel datele conversației. 'community' = chatul grupului. */
export async function poateAccesa(conv: string, userId: string) {
  const sb = service()
  const { data: profile } = await sb.from('profiles').select('role, active').eq('id', userId).single()
  if (!profile) return null
  const isAdmin = profile.role === 'admin'
  if (conv === 'community') return (isAdmin || profile.active !== false) ? { isAdmin, owner: null as string | null } : null
  const { data: c } = await sb.from('conversations').select('user_id, participant_a_id, participant_b_id').eq('id', conv).single()
  if (!c) return null
  const participant = c.user_id === userId || c.participant_a_id === userId || c.participant_b_id === userId
  if (!participant && !isAdmin) return null
  return { isAdmin, owner: (c.user_id as string | null) ?? null }
}

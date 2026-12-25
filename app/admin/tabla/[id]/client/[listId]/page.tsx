import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import Navbar from '@/components/layout/Navbar'
import ClientChat from '@/components/tabla/ClientChat'
import { esteProprietar } from '@/lib/avic/proprietar'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Chat client — Tabla' }

export default async function ChatClientPage({ params, searchParams }: { params: { id: string; listId: string }; searchParams: { card?: string; chat?: string } }) {
  const { id, listId } = await Promise.resolve(params)
  const sp = await Promise.resolve(searchParams)
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')
  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin') redirect('/dashboard')

  const { data: lista } = await supabase.from('tabla_lists').select('id, name, board_id, profile_id').eq('id', listId).single()
  if (!lista || lista.board_id !== id) notFound()

  const [{ data: chats }, { data: carduri }, { data: echipa }] = await Promise.all([
    supabase.from('tabla_chats').select('id, title, created_by, updated_at').eq('list_id', listId).order('updated_at', { ascending: false }).limit(100),
    supabase.from('tabla_cards').select('id, title').eq('list_id', listId).eq('archived', false).order('position'),
    supabase.from('profiles').select('id, name, email').eq('role', 'admin'),
  ])

  return (
    <div className="h-[100dvh] flex flex-col bg-gray-50 overflow-hidden">
      <Navbar profile={profile} />
      <ClientChat
        boardId={id}
        lista={{ id: lista.id, name: lista.name, legat: !!lista.profile_id }}
        chats={chats ?? []}
        carduri={carduri ?? []}
        echipa={(echipa ?? []).map(p => ({ id: p.id, nume: p.name || p.email.split('@')[0] }))}
        userId={user.id}
        cardInitial={sp.card ?? null}
        chatInitial={sp.chat ?? null}
        aratCost={esteProprietar(user.email)}
      />
    </div>
  )
}

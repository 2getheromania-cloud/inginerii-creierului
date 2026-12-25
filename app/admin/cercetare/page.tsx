import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import Navbar from '@/components/layout/Navbar'
import CercetareChat from '@/components/avic/CercetareChat'
import { esteProprietar } from '@/lib/avic/proprietar'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Cercetare — Asistentul Virtual IC' }

export default async function CercetarePage({ searchParams }: { searchParams: { chat?: string } }) {
  const sp = await Promise.resolve(searchParams)
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')
  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin') redirect('/dashboard')

  const { data: chats } = await supabase.from('avic_cercetare_chats').select('id, title, updated_at')
    .eq('user_id', user.id).order('updated_at', { ascending: false }).limit(100)

  return (
    <div className="h-[100dvh] flex flex-col bg-gray-50 overflow-hidden">
      <Navbar profile={profile} />
      <CercetareChat chats={chats ?? []} chatInitial={sp.chat ?? null} aratCost={esteProprietar(user.email)} />
    </div>
  )
}

import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import Navbar from '@/components/layout/Navbar'
import TablaClient from '@/components/tabla/TablaClient'
import { esteProprietar } from '@/lib/avic/proprietar'
import type { TBoard, Persoana } from '@/components/tabla/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Tabla — Inginerii Creierului' }

export default async function TablaPage({ params }: { params: { id: string } }) {
  const { id } = await Promise.resolve(params)
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')
  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin') redirect('/dashboard')

  const [{ data: boards }, { data: oameni }] = await Promise.all([
    supabase.from('tabla_boards').select('id, name, position').order('position'),
    supabase.from('profiles').select('id, name, email, role').order('name'),
  ])
  const board = (boards ?? []).find(b => b.id === id)
  if (!board) notFound()

  const persoane = (oameni ?? []) as (Persoana & { role: string })[]
  const cursanti = persoane.filter(p => p.role !== 'admin').map(({ role: _r, ...rest }) => rest)
  const admini = persoane.filter(p => p.role === 'admin').map(({ role: _r, ...rest }) => rest)

  return (
    <div className="h-[100dvh] flex flex-col bg-gray-50 overflow-hidden">
      <Navbar profile={profile} />
      <TablaClient
        board={board as TBoard}
        boards={(boards ?? []) as TBoard[]}
        cursanti={cursanti}
        admini={admini}
        userId={user.id}
        aratCost={esteProprietar(user.email)}
      />
    </div>
  )
}

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'

export const dynamic = 'force-dynamic'

// /admin/tabla → prima tablă (o creează dacă nu există încă niciuna)
export default async function TablaIndex() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')
  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin') redirect('/dashboard')

  const { data: boards } = await supabase.from('tabla_boards').select('id').order('position').limit(1)
  if (boards?.length) redirect(`/admin/tabla/${boards[0].id}`)

  const { data: noua } = await supabase.from('tabla_boards')
    .insert({ name: 'Inginerii Creierului', position: 1024 }).select('id').single()
  if (noua) redirect(`/admin/tabla/${noua.id}`)
  redirect('/admin')
}

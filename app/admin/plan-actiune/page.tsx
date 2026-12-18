// /admin/traseu — lista de pași a programului.
//
// Lista nu stă în cod, ca să n-o schimbe un programator de fiecare dată: se
// editează aici. Ziua e față de data de start a cursantului, negativă pentru
// ce se face înainte de start.

import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import AppShell from '@/components/layout/AppShell'
import TraseuEditor from '@/components/traseu/TraseuEditor'
import type { PasTraseu } from '@/lib/traseu'
import type { Persoana } from '@/components/tabla/types'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Planul de acțiune — Inginerii Creierului' }

export default async function PaginaPlanActiune() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')
  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin') redirect('/dashboard')

  const [{ data: pasi }, { data: echipa }] = await Promise.all([
    supabase.from('traseu_pasi').select('*').order('pozitie'),
    supabase.from('profiles').select('id, name, email').eq('role', 'admin').order('name'),
  ])

  return (
    <AppShell profile={profile}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Planul de acțiune</h1>
          <p className="text-gray-500 mt-1">
            Pașii pe care îi vede clientul, în tabul Curs, așezați pe săptămâna lor. Linkurile de aici
            sunt singurele care ajung la el. Bifarea o face tot echipa.
          </p>
          <p className="text-gray-400 text-sm mt-2">
            Pașii interni ai echipei stau separat, în{' '}
            <Link href="/admin/traseu" className="text-sky-700 hover:underline">
              traseu
            </Link>
            .
          </p>
        </div>
        <TraseuEditor
          pasiInitiali={(pasi ?? []) as PasTraseu[]}
          echipa={(echipa ?? []) as Persoana[]}
          fel="plan"
        />
      </div>
    </AppShell>
  )
}

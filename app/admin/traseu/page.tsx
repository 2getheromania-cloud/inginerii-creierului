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
export const metadata = { title: 'Traseul clientului — Inginerii Creierului' }

export default async function PaginaTraseu() {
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
          <h1 className="text-2xl font-bold text-gray-900">Traseul clientului</h1>
          <p className="text-gray-500 mt-1">
            Pașii operaționali ai echipei: ce are de făcut fiecare și când. Ziua se socotește de la data
            de start a cursantului; negativ înseamnă înainte de start. Responsabilul primește un email
            când pasul ajunge la termen.
          </p>
          <p className="text-gray-400 text-sm mt-2">
            Ce vede clientul stă separat, în{' '}
            <Link href="/admin/plan-actiune" className="text-sky-700 hover:underline">
              planul de acțiune
            </Link>
            .
          </p>
        </div>
        <TraseuEditor
          pasiInitiali={(pasi ?? []) as PasTraseu[]}
          echipa={(echipa ?? []) as Persoana[]}
          fel="traseu"
        />
      </div>
    </AppShell>
  )
}

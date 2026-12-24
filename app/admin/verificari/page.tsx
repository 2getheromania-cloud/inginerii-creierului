// /admin/verificari — cardurile marcate cu steguleț, care așteaptă răspuns.
//
// Din ședința de echipă: în primele luni, interpretarea analizelor nu merge
// direct la client. Sarah sau Ioana o marchează pe cardul din tablă, iar
// administratorul o vede aici, într-un singur loc, în loc să o caute prin
// mesaje.

import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import Navbar from '@/components/layout/Navbar'
import BifaVerificat from '@/components/admin/BifaVerificat'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Verificări — Inginerii Creierului' }

interface Rand {
  id: string
  title: string
  review_note: string
  review_requested_at: string | null
  review_requested_by: string | null
  tabla_lists: { name: string; board_id: string } | null
}

function deCateZile(iso: string | null) {
  if (!iso) return null
  const zile = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (zile <= 0) return 'azi'
  if (zile === 1) return 'de ieri'
  return `de ${zile} zile`
}

export default async function VerificariPage() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')
  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin') redirect('/dashboard')

  const [{ data: carduri }, { data: oameni }] = await Promise.all([
    supabase
      .from('tabla_cards')
      .select('id, title, review_note, review_requested_at, review_requested_by, tabla_lists!inner(name, board_id)')
      .eq('review_state', 'pending')
      .eq('archived', false)
      .order('review_requested_at', { ascending: true }),
    supabase.from('profiles').select('id, name, email').eq('role', 'admin'),
  ])

  const randuri = (carduri ?? []) as unknown as Rand[]
  const numeDupaId = Object.fromEntries(
    (oameni ?? []).map(o => [o.id, (o.name as string | null)?.trim() || (o.email as string)])
  )

  return (
    <div className="min-h-[100dvh] bg-gray-50">
      <Navbar profile={profile} />
      <main className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Verificări</h1>
          <p className="text-gray-500 mt-1">
            Cardurile marcate de echipă, care așteaptă răspunsul dumneavoastră înainte să meargă la client.
          </p>
        </div>

        {randuri.length === 0 ? (
          <div className="rounded-2xl border border-gray-100 bg-white px-5 py-8 text-center">
            <p className="text-gray-500">Nimic în așteptare.</p>
          </div>
        ) : (
          <ul className="space-y-3">
            {randuri.map(r => (
              <li key={r.id} className="rounded-2xl border border-amber-200 bg-white px-5 py-4 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-gray-900">{r.title}</p>
                  <span className="text-xs text-amber-700 font-medium">
                    🚩 {deCateZile(r.review_requested_at)}
                  </span>
                </div>
                <p className="text-sm text-gray-500">
                  {r.tabla_lists?.name ?? 'fără listă'}
                  {r.review_requested_by && ` · cerut de ${numeDupaId[r.review_requested_by] ?? 'cineva din echipă'}`}
                </p>
                {r.review_note && (
                  <p className="text-sm text-gray-700 whitespace-pre-wrap bg-amber-50 rounded-lg px-3 py-2">
                    {r.review_note}
                  </p>
                )}
                <BifaVerificat cardId={r.id} userId={user.id} />
                {r.tabla_lists?.board_id && (
                  <Link
                    href={`/admin/tabla/${r.tabla_lists.board_id}`}
                    className="inline-block text-sm text-sky-700 hover:underline"
                  >
                    Deschide tabla ↗
                  </Link>
                )}
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}

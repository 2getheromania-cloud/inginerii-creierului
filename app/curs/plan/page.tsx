// /curs/plan — planul de acțiune întreg, pe săptămâni.
//
// Documentul din Drive avea o listă lungă, cu tot programul deodată. Aici e
// aceeași listă, dar așezată pe săptămâni și cu ce s-a făcut deja bifat, ca
// omul să vadă unde e, nu doar ce îl așteaptă.

import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import AppShell from '@/components/layout/AppShell'
import { Cadru, Sprancena, BandaAdmin } from '@/components/curs/ui'
import { RandPlan } from '@/components/curs/PlanActiune'
import { planulCursantului, peSaptamani, type PasPlan } from '@/lib/plan-actiune'
import type { StareTraseu } from '@/lib/traseu'
import { contextCurs } from '../context'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Planul de acțiune — Inginerii Creierului' }

export default async function PaginaPlan({
  searchParams,
}: {
  searchParams: Promise<{ saptamana?: string }>
}) {
  const { saptamana: ceruta } = await searchParams
  const ctx = await contextCurs(ceruta)
  const { profile, saptamana, esteAdmin, previzualizare, cu } = ctx

  const supabase = createClient()
  const [{ data: pasi }, { data: stari }] = await Promise.all([
    supabase.from('traseu_pasi').select('*').eq('activ', true).order('pozitie'),
    supabase
      .from('traseu_stari')
      .select('pas_id, user_id, stare, nota, facut_de, facut_la')
      .eq('user_id', profile.id),
  ])

  const plan = planulCursantului((pasi ?? []) as PasPlan[], (stari ?? []) as StareTraseu[])
  const grupe = peSaptamani(plan)
  const facuti = plan.filter(p => p.facut).length

  return (
    <AppShell profile={profile}>
      {esteAdmin && (
        <BandaAdmin previzualizare={previzualizare} saptamanaProprie={profile.week} actiune="/curs/plan" />
      )}

      <section className="mx-auto max-w-3xl rounded-3xl bg-[#133D13] px-5 py-8 text-[#F1EAE0] sm:px-10">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-[#B08A3C]">
          Program Refacere Microbiom Intestinal
        </p>
        <h1 className="mt-2 font-serif text-3xl leading-tight sm:text-4xl">Planul de acțiune</h1>
        <p className="mt-2 text-[#F1EAE0]/80">
          {plan.length > 0
            ? `${facuti} din ${plan.length} puse la punct · ești în săptămâna ${saptamana}`
            : 'Planul se completează odată cu startul programului.'}
        </p>
      </section>

      <div className="mx-auto mt-6 max-w-3xl space-y-6">
        {grupe.map(({ saptamana: s, pasi: aleSale }) => (
          <Cadru key={s}>
            <Sprancena>
              {s === saptamana ? 'Săptămâna aceasta' : `Săptămâna ${s}`}
            </Sprancena>
            <h2 className="mt-1 font-serif text-2xl">
              {s <= saptamana ? 'De pus la punct' : 'Urmează'}
            </h2>
            <ul className="mt-4">
              {aleSale.map(p => (
                <RandPlan key={p.id} pas={p} />
              ))}
            </ul>
          </Cadru>
        ))}

        {grupe.length === 0 && (
          <Cadru>
            <p className="text-[#5E534A]">
              Planul tău nu are încă pași. Echipa îl completează la începutul programului.
            </p>
          </Cadru>
        )}

        <Cadru>
          <Sprancena>Cum se bifează</Sprancena>
          <p className="mt-2 text-[#5E534A]">
            Pașii îi închide echipa, pe măsură ce se fac. Bifa verde e o confirmare că s-a
            întâmplat, nu ceva ce trebuie să apeși tu. Dacă un pas e făcut și nu apare bifat,
            scrie la <Link href="/mesaje" className="text-[#8F6E2A] underline underline-offset-4">Mesaje</Link>.
          </p>
        </Cadru>

        <p className="text-center">
          <Link href={cu('/curs')} className="text-sm font-semibold text-[#8F6E2A] hover:text-[#B08A3C]">
            ← Înapoi la curs
          </Link>
        </p>
      </div>
    </AppShell>
  )
}

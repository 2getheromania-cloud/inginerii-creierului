// Planul de acțiune în tabul Curs.
//
// Pe pagina de start a cursului apare doar ce ține de săptămâna curentă —
// restul e strâns, ca tot ce e pe pagina aia. Lista întreagă stă la
// /curs/plan.
//
// Nu are butoane de bifat: pașii îi închide echipa, din fișa cursantului.
// Bifa verde e o confirmare, nu o sarcină.

import Link from 'next/link'
import { Cadru, Sprancena } from '@/components/curs/ui'
import type { PasPlanAfisat } from '@/lib/plan-actiune'

function Linkuri({ linkuri }: { linkuri: { text: string; url: string }[] }) {
  if (!linkuri.length) return null
  return (
    <p className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1">
      {linkuri.map(l => (
        <a
          key={l.url}
          href={l.url}
          target="_blank"
          rel="noopener noreferrer"
          className="text-sm text-[#8F6E2A] underline decoration-[#E2D8C8] underline-offset-4 hover:decoration-[#B08A3C]"
        >
          {l.text}
        </a>
      ))}
    </p>
  )
}

export function RandPlan({ pas }: { pas: PasPlanAfisat }) {
  return (
    <li className="flex gap-3 border-t border-[#E2D8C8] py-4 first:border-t-0">
      <span
        aria-hidden
        className={
          'mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full text-xs font-bold ' +
          (pas.facut
            ? 'bg-[#133D13] text-[#F1EAE0]'
            : 'ring-1 ring-[#CFC2AC] text-transparent')
        }
      >
        ✓
      </span>
      <span className="min-w-0">
        <span className={'block font-semibold ' + (pas.facut ? 'text-[#5E534A]' : 'text-[#1C1713]')}>
          {pas.nume}
        </span>
        {pas.descriere && <span className="mt-0.5 block text-sm text-[#5E534A]">{pas.descriere}</span>}
        <Linkuri linkuri={pas.linkuri} />
      </span>
    </li>
  )
}

/** Blocul de pe pagina de start a cursului: doar săptămâna curentă. */
export default function PlanActiune({
  pasi,
  saptamana,
  hrefTot,
}: {
  pasi: PasPlanAfisat[]
  saptamana: number
  hrefTot: string
}) {
  const aleSaptamanii = pasi.filter(p => p.saptamana === saptamana)
  const ramase = pasi.filter(p => p.saptamana < saptamana && !p.facut)

  if (!pasi.length) return null

  return (
    <Cadru>
      <Sprancena>Planul de acțiune</Sprancena>
      <h2 className="mt-1 font-serif text-2xl">
        {aleSaptamanii.length ? 'Ce se pune la punct acum' : 'Nimic nou de pus la punct'}
      </h2>

      {aleSaptamanii.length > 0 ? (
        <ul className="mt-4">
          {aleSaptamanii.map(p => (
            <RandPlan key={p.id} pas={p} />
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-[#5E534A]">
          Săptămâna aceasta nu se adaugă nimic la plan. Continui cu ce e deja pornit.
        </p>
      )}

      {ramase.length > 0 && (
        <p className="mt-4 rounded-xl bg-[#F3EDE2] px-4 py-3 text-sm text-[#5E534A]">
          {ramase.length === 1
            ? 'Un pas din săptămânile trecute e încă deschis.'
            : `${ramase.length} pași din săptămânile trecute sunt încă deschiși.`}{' '}
          Îi vezi în planul întreg; dacă unul e făcut și nu apare bifat, spune echipei.
        </p>
      )}

      <Link
        href={hrefTot}
        className="mt-5 inline-block text-sm font-semibold text-[#8F6E2A] hover:text-[#B08A3C]"
      >
        Vezi planul întreg →
      </Link>
    </Cadru>
  )
}

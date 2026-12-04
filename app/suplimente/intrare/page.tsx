// Aterizarea linkului de intrare trimis după plata abonamentului Pro.
// Aceeași logică de sesiune ca la „Cele 7 Etape" (app/cele-7-etape/intrare/Intrare.tsx).
import { Suspense } from 'react'
import Intrare from '@/app/cele-7-etape/intrare/Intrare'

export const dynamic = 'force-dynamic'

export default function PaginaIntrare() {
  return (
    <div style={{ padding: '3rem 1rem' }}>
      <Suspense fallback={<div className="max-w-prose"><h1 className="font-serif text-3xl">Se deschide contul…</h1></div>}>
        <Intrare destinatie="/suplimente#verifica" />
      </Suspense>
    </div>
  )
}

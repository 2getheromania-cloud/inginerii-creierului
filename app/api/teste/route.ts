// /api/teste — primește rezultatele celor 5 teste de pe ingineriicreierului.ro/teste.html
//
// Pagina de teste e statică, pe alt domeniu, și până acum deschidea clientul de
// email al participantului cu un mesaj pregătit: dacă omul nu apăsa „trimite",
// sau nu avea un client de email configurat pe telefon, rezultatul nu ajungea
// nicăieri și nimeni nu afla. Ruta asta primește rezultatul direct: îl scrie ca
// un card în tablă, în lista „Rezultate prospecți (înainte de 1:1)", și trimite
// o înștiințare la microbiom@.
//
// Ruta e deschisă, fără autentificare — participanții nu au cont. De aceea:
// câmp-capcană, limite de mărime la tot ce intră, și text curat în card, nu HTML.

import { NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/server'
import { sendRezultateTeste } from '@/lib/email/resend'

export const dynamic = 'force-dynamic'

const LISTA = 'Rezultate prospecți (înainte de 1:1)'
const DESTINATAR = 'microbiom@ingineriicreierului.ro'

// Doar pagina de teste are voie să trimită aici.
const ORIGINI = [
  'https://ingineriicreierului.ro',
  'https://www.ingineriicreierului.ro',
]

function antete(origine: string | null) {
  const permis = origine && ORIGINI.includes(origine) ? origine : ORIGINI[0]
  return {
    'Access-Control-Allow-Origin': permis,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

export async function OPTIONS(req: Request) {
  return new NextResponse(null, { status: 204, headers: antete(req.headers.get('origin')) })
}

/** Taie un text la o lungime maximă și curăță spațiile de la capete. */
function taie(valoare: unknown, maxim: number): string {
  return typeof valoare === 'string' ? valoare.trim().slice(0, maxim) : ''
}

export async function POST(req: Request) {
  const headers = antete(req.headers.get('origin'))
  const raspunde = (corp: Record<string, unknown>, status = 200) =>
    NextResponse.json(corp, { status, headers })

  let date: Record<string, unknown>
  try {
    date = await req.json()
  } catch {
    return raspunde({ error: 'date necitibile' }, 400)
  }

  // Câmpul-capcană e ascuns în pagină: un om nu-l vede, deci nu-l completează.
  if (taie(date.capcana, 200)) return raspunde({ ok: true })

  // Datele despre sănătate se primesc doar cu acord explicit (art. 9 alin. 2 lit. a GDPR).
  // Pagina trimite acordul bifat, versiunea textului și momentul; fără ele, nu scriem nimic.
  if (date.acord !== true) return raspunde({ error: 'lipsește acordul GDPR' }, 400)
  const acordVersiune = taie(date.acordVersiune, 60) || 'necunoscută'
  const acordLa = taie(date.acordLa, 40)

  const nume = taie(date.nume, 120)
  const rezumat = taie(date.rezumat, 20000)
  if (!nume || !rezumat) return raspunde({ error: 'lipsește numele sau rezumatul' }, 400)

  const email = taie(date.email, 160)
  const moment = taie(date.moment, 80)
  const dataCompletarii = taie(date.data, 40)

  const supabase = createServiceClient()

  // Lista se caută după nume, nu după un id scris în cod: dacă cineva o
  // redenumește sau o șterge, ruta o face la loc în loc să arunce rezultatul.
  const { data: board } = await supabase
    .from('tabla_boards')
    .select('id')
    .order('position')
    .limit(1)
    .maybeSingle()
  if (!board) return raspunde({ error: 'nicio tablă' }, 500)

  let { data: lista } = await supabase
    .from('tabla_lists')
    .select('id')
    .eq('board_id', board.id)
    .eq('name', LISTA)
    .eq('archived', false)
    .maybeSingle()

  if (!lista) {
    const { data: ultima } = await supabase
      .from('tabla_lists')
      .select('position')
      .eq('board_id', board.id)
      .order('position', { ascending: false })
      .limit(1)
      .maybeSingle()
    const { data: creata, error } = await supabase
      .from('tabla_lists')
      .insert({ board_id: board.id, name: LISTA, position: (ultima?.position ?? 0) + 1 })
      .select('id')
      .single()
    if (error || !creata) return raspunde({ error: 'lista nu s-a putut crea' }, 500)
    lista = creata
  }

  // Cardul nou stă primul: cine deschide tabla vede imediat ce tocmai a intrat.
  const { data: prima } = await supabase
    .from('tabla_cards')
    .select('position')
    .eq('list_id', lista.id)
    .order('position')
    .limit(1)
    .maybeSingle()

  const titlu = moment ? `${nume} — ${moment}` : nume
  const contact = [
    email ? `**Email:** ${email}` : null,
    dataCompletarii ? `**Completat:** ${dataCompletarii}` : null,
  ].filter(Boolean).join(' · ')
  const dovadaAcord = `**Acord GDPR:** dat pe pagina de teste (${acordVersiune}), ${acordLa || 'fără oră trimisă'}; primit de server ${new Date().toISOString()}`

  // Tabla își desenează singură markdownul linie cu linie, așa că rezumatul
  // intră așa cum e: scorurile rămân pe rânduri separate, iar simptomele
  // bifate, care încep cu „•", ajung listă.
  const descriere = [contact, dovadaAcord, '', rezumat].join('\n')

  const { error: eroareCard } = await supabase
    .from('tabla_cards')
    .insert({
      list_id: lista.id,
      title: titlu,
      description: descriere,
      position: (prima?.position ?? 1) - 1,
    })

  if (eroareCard) return raspunde({ error: 'cardul nu s-a putut scrie' }, 500)

  // Emailul vine după card: dacă pică, rezultatul e deja în tablă.
  try {
    await sendRezultateTeste(DESTINATAR, titlu, rezumat)
  } catch {
    return raspunde({ ok: true, email: false })
  }

  return raspunde({ ok: true })
}

// /api/cron/traseu — anunță responsabilul când un pas devine scadent.
//
// Rulează o dată pe zi. Pentru fiecare cursant activ cu dată de start, trece
// prin pașii nebifați și ia pe cei ajunși la termen. Anunțul pleacă o singură
// dată pe pas și pe om: momentul e însemnat în traseu_stari.anuntat_la, pe un
// rând fără stare de bifare.
//
// Un pas rămas nebifat nu mai generează emailuri zilnice — se vede oricum
// roșu în lista de cursanți, ca întârziere.

import { createClient as supa } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'
import { sendManualNotification } from '@/lib/email/resend'
import { calculeazaTraseu, type PasTraseu, type StareTraseu } from '@/lib/traseu'

function service() {
  return supa(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

const APP_URL = 'https://app.ingineriicreierului.ro'

// Anunțăm doar pașii ajunși la termen de curând. Un pas întârziat cu sute de
// zile — un cursant vechi căruia abia acum i se pune data de start — nu e o
// sarcină, e zgomot. Rămâne vizibil ca întârziere în lista de cursanți.
const FEREASTRA_ZILE = 14

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const auth = request.headers.get('authorization')
  if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const db = service()

  const [{ data: pasi }, { data: cursanti }, { data: stari }, { data: echipa }] = await Promise.all([
    db.from('traseu_pasi').select('*').eq('activ', true).order('pozitie'),
    db.from('profiles').select('id, name, email, app_start_date, active').eq('role', 'cursant'),
    db.from('traseu_stari').select('pas_id, user_id, stare, nota, facut_de, facut_la, anuntat_la'),
    db.from('profiles').select('id, name, email').eq('role', 'admin'),
  ])

  const listaPasi = (pasi ?? []) as PasTraseu[]
  if (!listaPasi.length) return NextResponse.json({ ok: true, anunturi: 0, nota: 'niciun pas definit' })

  const emailResponsabil = new Map(
    (echipa ?? []).map(a => [a.id as string, { email: a.email as string, nume: ((a.name as string | null)?.trim() || (a.email as string)) }])
  )

  // Rândurile existente: fie bifate, fie doar însemnate ca anunțate.
  const stariPeOm = new Map<string, StareTraseu[]>()
  const anuntate = new Set<string>()
  for (const s of (stari ?? []) as (StareTraseu & { anuntat_la: string | null })[]) {
    if (s.anuntat_la) anuntate.add(`${s.user_id}:${s.pas_id}`)
    if (s.stare === 'facut' || s.stare === 'sarit') {
      const l = stariPeOm.get(s.user_id) ?? []
      l.push(s)
      stariPeOm.set(s.user_id, l)
    }
  }

  // Grupăm pe responsabil: un email pe om, cu tot ce i-a ajuns la termen azi.
  const deTrimis = new Map<string, { nume: string; email: string; randuri: string[] }>()
  const deInsemnat: { user_id: string; pas_id: string }[] = []

  for (const c of (cursanti ?? [])) {
    if (c.active === false) continue
    const start = c.app_start_date as string | null
    if (!start) continue

    const bifate = new Set((stariPeOm.get(c.id as string) ?? []).map(s => s.pas_id))
    const traseu = calculeazaTraseu(listaPasi, stariPeOm.get(c.id as string) ?? [], start)

    for (const p of traseu) {
      if (bifate.has(p.pas.id)) continue
      if (p.stare !== 'scadent' && p.stare !== 'intarziat') continue
      if (p.intarziere > FEREASTRA_ZILE) continue
      if (anuntate.has(`${c.id}:${p.pas.id}`)) continue
      if (!p.pas.responsabil_id) continue

      const r = emailResponsabil.get(p.pas.responsabil_id)
      if (!r) continue

      const intrare = deTrimis.get(p.pas.responsabil_id) ?? { nume: r.nume, email: r.email, randuri: [] }
      const numeCursant = ((c.name as string | null)?.trim() || (c.email as string))
      intrare.randuri.push(`• ${numeCursant} — ${p.pas.nume}${p.intarziere > 0 ? ` (întârziat ${p.intarziere} zile)` : ''}`)
      deTrimis.set(p.pas.responsabil_id, intrare)
      deInsemnat.push({ user_id: c.id as string, pas_id: p.pas.id })
    }
  }

  let trimise = 0
  for (const r of Array.from(deTrimis.values())) {
    try {
      await sendManualNotification(
        r.email,
        `Traseu: ${r.randuri.length} ${r.randuri.length === 1 ? 'pas a ajuns la termen' : 'pași au ajuns la termen'}`,
        [
          `Bună, ${r.nume}.`,
          '',
          'Pașii de mai jos au ajuns la termen și nu sunt bifați:',
          '',
          ...r.randuri,
          '',
          `Se bifează în fișa cursantului: ${APP_URL}/admin`,
        ].join('\n')
      )
      trimise++
    } catch (e) {
      console.error('[cron/traseu] email:', e)
    }
  }

  // Însemnăm ce am anunțat, ca să nu plece de două ori. Starea 'anuntat' nu e
  // o bifă — pasul rămâne deschis — iar bifa echipei o suprascrie când vine.
  if (deInsemnat.length) {
    const acum = new Date().toISOString()
    const { error } = await db.from('traseu_stari').upsert(
      deInsemnat.map(x => ({ ...x, stare: 'anuntat', nota: '', anuntat_la: acum, facut_de: null })),
      { onConflict: 'user_id,pas_id' }
    )
    if (error) console.error('[cron/traseu] însemnare:', error.message)
  }

  return NextResponse.json({ ok: true, anunturi: trimise, pasi_anuntati: deInsemnat.length })
}

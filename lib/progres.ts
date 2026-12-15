/**
 * Punctele, seria și insignele — calculate din rapoartele zilnice care există
 * deja, fără tabele noi. Consecințe: nimic de migrat în producție, nimic care
 * se poate desincroniza, și toată lumea își vede din prima ce a câștigat în
 * trecut, inclusiv cei care s-au oprit acum o lună.
 */

export interface StatsProgres {
  total: number            // câte zile a raportat, cu totul
  serie: number            // seria curentă (iertătoare, vezi mai jos)
  serieMax: number         // cea mai lungă serie din istoric
  ultimaZi: string | null
  zileDeLaUltima: number | null
  puncte: number
  insigne: Insigna[]
}

export interface Insigna {
  id: string
  nume: string
  semn: string
  descriere: string
  puncte: number
}

function iso(d: Date): string {
  return d.toISOString().split('T')[0]
}

function zileIntre(a: string, b: string): number {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)
}

/**
 * Seria, cu o zi de grație: se rupe abia după DOUĂ zile ratate la rând.
 * Versiunea veche din lib/utils o rupea la prima zi pierdută, ceea ce înseamnă
 * că un om cu patruzeci de zile în spate și o răceală ajungea la zero și
 * primea mesajul pentru începători. Nimeni nu revine după așa ceva.
 */
export function serieIertatoare(datesSorted: string[], azi: string): number {
  if (!datesSorted.length) return 0
  const set = new Set(datesSorted)
  const ultima = datesSorted[datesSorted.length - 1]
  // dacă lipsesc 3+ zile de la ultimul raport, seria s-a încheiat
  if (zileIntre(ultima, azi) > 2) return 0

  let serie = 0
  let ratateLaRand = 0
  const cursor = new Date(azi)

  for (let i = 0; i < 400; i++) {
    const zi = iso(cursor)
    if (set.has(zi)) {
      serie++
      ratateLaRand = 0
    } else if (zi !== azi) {
      // ziua de azi necompletată încă nu strică nimic
      ratateLaRand++
      if (ratateLaRand >= 2) break
    }
    cursor.setDate(cursor.getDate() - 1)
  }
  return serie
}

function serieMaxima(datesSorted: string[]): number {
  let max = 0, curent = 0, anterior: string | null = null
  for (const z of datesSorted) {
    curent = anterior && zileIntre(anterior, z) <= 2 ? curent + 1 : 1
    if (curent > max) max = curent
    anterior = z
  }
  return max
}

/** A revenit cineva după o pauză de o săptămână sau mai mult? */
function areRevenire(datesSorted: string[]): boolean {
  for (let i = 1; i < datesSorted.length; i++) {
    if (zileIntre(datesSorted[i - 1], datesSorted[i]) >= 7) return true
  }
  return false
}

/** Cel mai bun interval de 7 zile: câte raportări a strâns în el. */
function celMaiBunSapt(datesSorted: string[]): number {
  let max = 0
  for (let i = 0; i < datesSorted.length; i++) {
    let n = 0
    for (let j = i; j < datesSorted.length; j++) {
      if (zileIntre(datesSorted[i], datesSorted[j]) < 7) n++
      else break
    }
    if (n > max) max = n
  }
  return max
}

interface Context {
  total: number
  serie: number
  serieMax: number
  revenire: boolean
  celMaiBunSapt: number
  saptamana: number
}

const DEFINITII: (Insigna & { castigata: (c: Context) => boolean })[] = [
  { id: 'primul-pas', nume: 'Primul pas', semn: '🌱', puncte: 20,
    descriere: 'Primul raport completat. De aici începe tot.',
    castigata: c => c.total >= 1 },

  { id: 'o-saptamana', nume: 'O săptămână', semn: '🪴', puncte: 40,
    descriere: 'Șapte zile raportate. Nu neapărat la rând — șapte.',
    castigata: c => c.total >= 7 },

  { id: 'douazeci-si-unu', nume: 'Douăzeci și unu', semn: '🌿', puncte: 80,
    descriere: 'Douăzeci și una de zile. Cât ține un Detox.',
    castigata: c => c.total >= 21 },

  { id: 'o-luna', nume: 'O lună', semn: '🌳', puncte: 120,
    descriere: 'Treizeci de zile adunate. Microbiomul a avut timp să observe.',
    castigata: c => c.total >= 30 },

  { id: 'o-suta', nume: 'O sută', semn: '🏔️', puncte: 300,
    descriere: 'O sută de zile raportate. Puțini ajung aici.',
    castigata: c => c.total >= 100 },

  { id: 'sapte-la-rand', nume: 'Șapte la rând', semn: '🔥', puncte: 60,
    descriere: 'O serie de șapte zile fără pauză.',
    castigata: c => c.serieMax >= 7 },

  { id: 'paisprezece-la-rand', nume: 'Paisprezece la rând', semn: '⚡', puncte: 100,
    descriere: 'Două săptămâni neîntrerupte.',
    castigata: c => c.serieMax >= 14 },

  { id: 'saptamana-plina', nume: 'Săptămână plină', semn: '✅', puncte: 70,
    descriere: 'Șapte zile dintr-o săptămână, toate.',
    castigata: c => c.celMaiBunSapt >= 7 },

  { id: 'revenire', nume: 'Revenirea', semn: '🧭', puncte: 90,
    descriere: 'Te-ai oprit o vreme și te-ai întors. Asta e mai greu decât să nu te oprești.',
    castigata: c => c.revenire },

  { id: 'jumatate', nume: 'Jumătatea drumului', semn: '🧗', puncte: 150,
    descriere: 'Săptămâna 12 din 24.',
    castigata: c => c.saptamana >= 12 },

  { id: 'absolvent', nume: 'Absolvent', semn: '🎓', puncte: 400,
    descriere: 'Douăzeci și patru de săptămâni. Programul întreg.',
    castigata: c => c.saptamana >= 24 },
]

export const TOATE_INSIGNELE = DEFINITII.map(({ castigata: _c, ...rest }) => rest)

export function calculeazaProgres(
  rapoarte: { date: string }[],
  saptamana: number,
  azi: string,
): StatsProgres {
  const date = Array.from(new Set(rapoarte.map(r => r.date))).sort()
  const total = date.length
  const serie = serieIertatoare(date, azi)
  const serieMax = serieMaxima(date)

  const ctx: Context = {
    total, serie, serieMax,
    revenire: areRevenire(date),
    celMaiBunSapt: celMaiBunSapt(date),
    saptamana,
  }

  const insigne = DEFINITII.filter(d => d.castigata(ctx))
    .map(({ castigata: _c, ...rest }) => rest)

  const ultimaZi = total ? date[date.length - 1] : null

  return {
    total,
    serie,
    serieMax,
    ultimaZi,
    zileDeLaUltima: ultimaZi ? zileIntre(ultimaZi, azi) : null,
    puncte: total * 10 + insigne.reduce((s, i) => s + i.puncte, 0),
    insigne,
  }
}

/** Ultimele N zile, ca șir de bifat/nebifat — pentru șiragul de puncte din panou. */
export function ultimeleZile(rapoarte: { date: string }[], azi: string, n = 14): { zi: string; facut: boolean }[] {
  const set = new Set(rapoarte.map(r => r.date))
  const out: { zi: string; facut: boolean }[] = []
  const cursor = new Date(azi)
  cursor.setDate(cursor.getDate() - (n - 1))
  for (let i = 0; i < n; i++) {
    const zi = iso(cursor)
    out.push({ zi, facut: set.has(zi) })
    cursor.setDate(cursor.getDate() + 1)
  }
  return out
}

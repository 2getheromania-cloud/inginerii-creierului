// Traseul clientului: unde e fiecare om pe parcursul programului.
//
// Calendarul propune, bifa confirmă. Fiecare pas are o zi față de data de
// start a cursantului; la data aceea pasul devine scadent. Rămâne deschis
// până îl bifează cineva din echipă, iar între timp numără zilele de
// întârziere.
//
// Un cursant fără app_start_date nu are traseu: nu avem de unde socoti zilele.

export interface PasTraseu {
  id: string
  cod: string
  nume: string
  descriere: string
  zi_offset: number
  responsabil_id: string | null
  pozitie: number
  activ: boolean
  /** Pasul apare și în planul de acțiune al cursantului, în tabul Curs. */
  vizibil_cursant?: boolean
  linkuri?: { text: string; url: string }[]
}

export interface StareTraseu {
  pas_id: string
  user_id: string
  stare: 'facut' | 'sarit' | 'anuntat'
  nota: string
  facut_de: string | null
  facut_la: string
}

export type StarePas = 'facut' | 'sarit' | 'intarziat' | 'scadent' | 'urmeaza' | 'fara_start'

export interface PasCalculat {
  pas: PasTraseu
  stare: StarePas
  /** Data la care pasul devine scadent, ISO (zi). */
  scadent_la: string | null
  /** Zile de întârziere; 0 dacă nu e întârziat. */
  intarziere: number
  nota: string
  facut_la: string | null
  facut_de: string | null
}

const ZI = 86_400_000

/** Miezul nopții locale, ca diferențele să fie în zile întregi. */
function laZi(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())
}

function dataPasului(start: string, offset: number): Date {
  const d = new Date(start)
  return new Date(laZi(d) + offset * ZI)
}

/**
 * Starea fiecărui pas pentru un cursant.
 *
 * `intarziere` se socotește doar pentru pașii nebifați care au trecut de
 * ziua lor. Un pas bifat rămâne bifat, oricât de târziu s-a făcut.
 */
export function calculeazaTraseu(
  pasi: PasTraseu[],
  stari: StareTraseu[],
  appStartDate: string | null,
  acum: Date = new Date()
): PasCalculat[] {
  const dupaId = new Map(stari.map(s => [s.pas_id, s]))
  const azi = laZi(acum)

  return pasi
    .filter(p => p.activ)
    .sort((a, b) => a.pozitie - b.pozitie)
    .map(pas => {
      const s = dupaId.get(pas.id)
      // 'anuntat' nu e o bifă: rândul ține minte doar că a plecat anunțul,
      // iar pasul rămâne deschis, socotit din calendar ca oricare altul.
      if (s && (s.stare === 'facut' || s.stare === 'sarit')) {
        return {
          pas,
          stare: s.stare as StarePas,
          scadent_la: appStartDate ? dataPasului(appStartDate, pas.zi_offset).toISOString().slice(0, 10) : null,
          intarziere: 0,
          nota: s.nota,
          facut_la: s.facut_la,
          facut_de: s.facut_de,
        }
      }

      // Fără dată de start nu există calendar: pasul nu „urmează", pur și
      // simplu nu e programat. Altfel lista de cursanți ar arăta un termen
      // care nu există.
      if (!appStartDate) {
        return { pas, stare: 'fara_start' as StarePas, scadent_la: null, intarziere: 0, nota: '', facut_la: null, facut_de: null }
      }

      const scadenta = dataPasului(appStartDate, pas.zi_offset)
      const zile = Math.floor((azi - scadenta.getTime()) / ZI)
      const stare: StarePas = zile > 0 ? 'intarziat' : zile === 0 ? 'scadent' : 'urmeaza'

      return {
        pas,
        stare,
        scadent_la: scadenta.toISOString().slice(0, 10),
        intarziere: zile > 0 ? zile : 0,
        nota: '',
        facut_la: null,
        facut_de: null,
      }
    })
}

/**
 * Pasul de arătat în lista de cursanți: cel mai vechi pas nebifat care a
 * ajuns la termen. Dacă nu e niciunul, primul care urmează. Dacă s-au bifat
 * toate, nimic.
 */
export function pasulCurent(traseu: PasCalculat[]): PasCalculat | null {
  return (
    traseu.find(p => p.stare === 'intarziat') ??
    traseu.find(p => p.stare === 'scadent') ??
    traseu.find(p => p.stare === 'urmeaza') ??
    traseu.find(p => p.stare === 'fara_start') ??
    null
  )
}

export function etichetaStare(p: PasCalculat): string {
  switch (p.stare) {
    case 'facut': return 'bifat'
    case 'sarit': return 'nu se aplică'
    case 'intarziat': return p.intarziere === 1 ? 'întârziat o zi' : `întârziat ${p.intarziere} zile`
    case 'scadent': return 'azi'
    case 'fara_start': return 'fără dată de start'
    default: return 'urmează'
  }
}

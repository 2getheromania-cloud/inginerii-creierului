// Memoria pe branduri a Cântarului suplimentelor.
// Ce declară un brand pentru TOATE produsele lui (fabrica GMP, testarea materiilor prime, laboratoare,
// fondator) nu se schimbă de la un produs la altul. O păstrăm și o refolosim, ca același brand să nu
// primească scoruri diferite de la o căutare la alta și ca o căutare să nu mai piardă timp pe ele.
//
// Două surse:
//  1. BRANDURI_VERIFICATE: date puse de mână, din paginile oficiale ale brandului (au prioritate).
//  2. Tabelul suplimente_branduri: ce a găsit căutarea automată (cu încredere medie sau ridicată).
//     Dacă tabelul nu există încă, totul merge ca înainte.
import { admin } from '@/lib/suplimente/pro'

// Criteriile care țin de brand, nu de produs. Certificările și calitatea produsului rămân pe produs.
export const CRITERII_BRAND = new Set(['fab1', 'fab2', 'fab3', 't1', 't2', 't3', 't4', 't5', 't6', 't7', 't8', 't9', 'i1', 'i3'])

export type DateBrand = {
  nume: string
  bifate: string[]
  motive: Record<string, string>
  sursa?: string
}

type Verificat = DateBrand & { alias: string[]; domenii: string[] }

// Verificate de Claude pe 9 dec 2026 din paginile oficiale. Bifăm doar ce scrie explicit.
export const BRANDURI_VERIFICATE: Verificat[] = [
  {
    nume: 'Swanson',
    alias: ['swanson', 'swanson health', 'swanson health products', 'swanson vitamins'],
    domenii: ['swansonvitamins.com'],
    sursa: 'https://www.swansonvitamins.com/quality/testing.html',
    // Nu bifăm: fab2 (multe produse sunt făcute de alți producători), t6 (testarea e „prin rotație”),
    // t7 (fără certificate de analiză publice pe lot), t9 („majoritatea” laboratoarelor, nu toate).
    bifate: ['fab1', 'fab3', 't1', 't2', 't3', 't4', 't5', 't8'],
    motive: {
      fab1: 'Swanson: unitate „Certified GMP Facility” recunoscută de NSF (swansonvitamins.com/quality).',
      fab3: 'Swanson: certificat NSF GMP pentru unitatea din Fargo (swansonvitamins.com/quality).',
      t1: 'Swanson: produsele finite testate de laboratoare terțe (swansonvitamins.com/quality/testing.html).',
      t2: 'Swanson: toate materiile prime testate înainte de producție (pagina de testare).',
      t3: 'Swanson: identitate prin FTIR/HPTLC (pagina de testare).',
      t4: 'Swanson: puritate HPLC și testare microbiologică (pagina de testare).',
      t5: 'Swanson: concentrație HPLC și verificarea dozei de pe etichetă (pagina de testare).',
      t8: 'Swanson: metale grele prin ICP-MS (pagina de testare).',
    },
  },
  {
    nume: 'Thorne',
    alias: ['thorne', 'thorne research', 'thorne healthtech', 'thorne health tech'],
    domenii: ['thorne.com'],
    sursa: 'https://www.thorne.com/quality',
    // Nu bifăm: t6 (lotul nu e spus explicit), t7 (fără COA publice), t8 (doar „contaminanți”, nu metale grele),
    // t9 (ISO 17025 nepomenit). Certificările de produs (ex. NSF Contents, NSF Sport) rămân pe produs.
    bifate: ['fab1', 'fab2', 'fab3', 't1', 't2', 't3', 't4', 't5', 'i1', 'i3'],
    motive: {
      fab1: 'Thorne: unitate certificată NSF și GRMA, inspecții FDA fără Form 483 (thorne.com/quality).',
      fab2: 'Thorne: fabricat în fabrica proprie din Summerville, Carolina de Sud, SUA (thorne.com/quality).',
      fab3: 'Thorne: „our facility is NSF certified” (thorne.com/quality).',
      t1: 'Thorne: laboratoare proprii plus testare la terți (thorne.com/quality).',
      t2: 'Thorne: materiile prime testate la sosire, ținute în carantină până trec (thorne.com/quality).',
      t3: 'Thorne: identitate testată la materii prime și produs finit (thorne.com/quality).',
      t4: 'Thorne: puritate și contaminare microbiologică testate (thorne.com/quality).',
      t5: 'Thorne: concentrația verificată la produsul finit (thorne.com/quality).',
      i1: 'Thorne: director științific dr. Nathan Price, PhD (comunicat Thorne, mai 2025).',
      i3: 'Thorne: brand recomandat de peste 47.000 de profesioniști din sănătate (comunicat Thorne, mai 2025).',
    },
  },
]

const SUFIXE = /\b(inc|llc|ltd|co|corp|company|gmbh|srl|sa|health products|health|products|vitamins?|nutrition|nutritionals|naturals?|foods?|labs?|laboratories|supplements?|usa)\b/g

export function cheieBrand(nume: string): string {
  return nume
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[®™©.,'’&]/g, ' ')
    .replace(SUFIXE, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function verificat(cheie: string): Verificat | undefined {
  if (!cheie) return undefined
  return BRANDURI_VERIFICATE.find(b => b.alias.some(a => cheieBrand(a) === cheie))
}

// Caută un brand verificat în textul căutării (nume, link sau text lipit), înainte de căutarea pe web.
export function brandDinText(text: string): DateBrand | undefined {
  const t = ` ${text.toLowerCase()} `
  return BRANDURI_VERIFICATE.find(b =>
    b.domenii.some(d => t.includes(d)) || b.alias.some(a => new RegExp(`[^a-z]${a.replace(/ /g, '\\s+')}[^a-z]`).test(t)),
  )
}

// Datele unui brand, după numele producătorului găsit de căutare.
export async function citesteBrand(producator: string): Promise<DateBrand | undefined> {
  const cheie = cheieBrand(producator)
  const v = verificat(cheie)
  if (v) return v
  if (!cheie) return undefined
  try {
    const { data } = await admin().from('suplimente_branduri').select('nume, bifate, motive').eq('cheie', cheie).maybeSingle()
    if (!data) return undefined
    return { nume: String(data.nume), bifate: (data.bifate as string[]) ?? [], motive: (data.motive as Record<string, string>) ?? {} }
  } catch {
    return undefined
  }
}

// După o căutare reușită, păstrăm bifele de brand găsite. Nu scriem peste brandurile verificate de mână.
export async function salveazaBrand(producator: string, bifate: string[], motive: Record<string, string>): Promise<void> {
  const cheie = cheieBrand(producator)
  if (!cheie || verificat(cheie)) return
  const deBrand = bifate.filter(id => CRITERII_BRAND.has(id))
  if (!deBrand.length) return
  try {
    const vechi = await citesteBrand(producator)
    const toate = Array.from(new Set([...(vechi?.bifate ?? []), ...deBrand]))
    const m: Record<string, string> = { ...(vechi?.motive ?? {}) }
    for (const id of deBrand) if (motive[id]) m[id] = motive[id]
    const { error } = await admin().from('suplimente_branduri').upsert({ cheie, nume: producator.slice(0, 120), bifate: toate, motive: m, actualizat: new Date().toISOString() })
    if (error) console.warn('[suplimente/branduri] nu s-a salvat', cheie, error.message)
    else console.log('[suplimente/branduri] salvat', cheie, toate.join(','))
  } catch (err) {
    console.warn('[suplimente/branduri] nu s-a salvat', cheie, err instanceof Error ? err.message : err)
  }
}

// Textul pentru prompt: ce știm deja despre brand, ca să nu se mai caute.
export function textBrand(b: DateBrand): string {
  const linii = b.bifate.map(id => `- ${id}: ${b.motive[id] ?? 'confirmat anterior'}`).join('\n')
  return `Date deja verificate despre brandul ${b.nume} (valabile pentru toate produsele lui; se adaugă automat la rezultat):\n${linii}\nNu mai căuta calitatea, fabrica sau testarea acestui brand: folosește apelurile pentru produs (ingrediente, aditivi, certificări de produs) și pentru retrageri sau avertismente.`
}

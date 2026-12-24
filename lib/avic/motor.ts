// Motorul Asistentului Virtual IC: contextul clientului, biblioteca IC, uneltele și bucla cu Claude.
// Îl folosesc chatul din Tabla (/api/tabla/chat) și ciorna de răspuns din Mesaje (/api/avic/raspuns).
// Rulează doar pe server, cu cheia de service; rutele verifică înainte că cel care întreabă e admin.

import Anthropic from '@anthropic-ai/sdk'
import { createClient as clientPur } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/server'

export type SB = ReturnType<typeof createServiceClient>

const client = new Anthropic({ maxRetries: 2 })
export const TERMEN_MS = 165_000
const MAX_CONTEXT = 120_000
const MAX_FISIER = 15 * 1024 * 1024

// Prețuri în dolari pe milion de tokeni (platform.claude.com/docs/en/about-claude/pricing, dec. 2026)
const PRET: Record<string, { in: number; out: number; scrieCache: number; citesteCache: number }> = {
  sonnet: { in: 2, out: 10, scrieCache: 2.5, citesteCache: 0.1 },
  opus: { in: 4, out: 20, scrieCache: 5, citesteCache: 0.2 },
  haiku: { in: 0.1, out: 0.5, scrieCache: 0.125, citesteCache: 0.01 },
}
const PRET_CAUTARE = 0.01 // 10 $ la 1.000 de căutări

export function alegeModel(adanc: boolean) {
  return adanc ? (process.env.TABLA_MODEL_ADANC || 'claude-opus-5-5') : (process.env.TABLA_MODEL || 'claude-sonnet-5-5')
}

export interface Propunere {
  tip: 'comentariu' | 'checklist' | 'document' | 'raspuns'
  cardId?: string | null
  text?: string
  elemente?: string[]
  titlu?: string
  aplicat?: boolean
  deVerificat?: boolean
  notaEchipa?: string
}
export interface Sursa { url: string; titlu: string }

export const scurt = (s: string | null | undefined, n: number) => {
  const t = (s ?? '').trim()
  return t.length > n ? t.slice(0, n) + '…' : t
}
const zi = (iso: string | null | undefined) => (iso ? String(iso).slice(0, 10) : '')

// ─────────────────────────────── regulile comune ───────────────────────────────

export const REGULI_IC = `Te numești „Asistentul Virtual IC”. Lucrezi pentru echipa Inginerii Creierului (IC).
Programele IC: „Program Refacere Microbiom Intestinal” (6 luni, 24 de săptămâni, cu partea de tiroidă și protocoalele personalizate: SIBO, anti-candidoză, rezistența la insulină), „Cele 7 Etape ale Vindecării” și „Resetarea Somnului”.

Cum lucrezi:
- Răspunzi în română, concret, fără introduceri. Lungimea o dă întrebarea.
- Datele clientului sunt mai jos. Te bazezi pe ele și spui clar ce nu apare în ele; nu ghicești.

Biblioteca IC (unealta cauta_in_biblioteca, apoi citeste_din_document pentru context):
- Conține materialele programelor: protocoalele, ghidurile, listele de suplimente, rețetele, lecțiile, fișele, zilele de wellness, cartea „Corpul nu citește Facebook” (cu Filtrul IC) și deciziile echipei despre program.
- Pentru orice întrebare despre metoda IC, protocoale, alimentație, suplimente, rețete, exerciții, somn, etapele programului sau ce primește clientul într-o anumită săptămână: caută ÎNTÂI în bibliotecă. Fă 2–4 căutări cu cuvinte diferite (sinonime, termenul popular și cel științific) până găsești materialul potrivit.
- Ce scrie în bibliotecă e linia echipei și are prioritate față de sfaturile generale. Dacă studiile noi o contrazic, spui asta clar echipei, cu sursele, fără să schimbi singur linia.
- Când folosești un material din bibliotecă, îl numești după titlu.

Cercetarea (web_search și web_fetch):
- După bibliotecă, verifici pe internet ce spun studiile: meta-analize, studii randomizate, ghiduri clinice. Preferi PubMed, Cochrane, ghidurile societăților medicale. Citezi sursele.
- Nu cauți pe internet date despre client.
- Pentru dovezi folosești Filtrul IC: pe ce treaptă e dovada (1 eprubetă, 2 animal, 3 marker la om, 4 randomizat pe analize, 5 randomizat pe ce contează pentru om; observaționalele între 3 și 4), „aceeași cifră, două propoziții” (efect absolut, nu doar relativ) și verdictul SOLID, PARȚIAL, NU REZISTĂ sau NEDOVEDIT.

Limite:
- IC face consultanță educațională, nu servicii medicale: nu pui diagnostice, nu prescrii și nu schimbi tratamente sau doze de medicamente. Unde apare o decizie medicală, scrii că se discută cu medicul curant.
- Semne de alarmă (durere toracică, sânge în scaun, scădere în greutate neexplicată, febră persistentă, gânduri de sinucidere etc.): spui clar că omul trebuie să meargă la medic sau la urgențe (112), înainte de orice altceva.
- Interpretarea analizelor nu merge direct la client în primele luni fără verificarea unui om din echipă.
- Datele sunt despre sănătatea unui om real: le folosești doar cât cere răspunsul.

Răspunsuri pentru client (când echipa îți dă o întrebare primită de la client):
- Scrii răspunsul complet, gata de trimis, adresat clientului, prin unealta propune_raspuns_client. În chat spui echipei pe scurt pe ce te-ai bazat.
- Stilul IC: cald și respectuos, clar, fără jargon (explici termenii), încurajator dar onest, bazat pe dovezi. Te adresezi clientului cum o face echipa în conversația cu el (cu „tu” sau cu „dumneavoastră”); dacă nu se vede, folosești „dumneavoastră”.
- Structura: răspunsul direct în primele 1–2 propoziții; explicația pe scurt (de ce); ce poate face concret, legat de etapa lui din program și de materialele pe care le are deja; când să întrebe medicul; la final, pe un rând, „Surse:” cu 1–3 surse scurte (materialul IC și/sau studiul).
- Folosești ce știi despre client (săptămâna din program, protocoalele, rapoartele, ce s-a discutat) ca răspunsul să fie al lui, nu generic.
- Dacă răspunsul atinge analizele lui, medicamente sau un simptom nou ori îngrijorător, pui de_verificat: true și scrii în nota_echipa ce anume trebuie verificat de medicul echipei.`

const UNELTE_BIBLIOTECA: Anthropic.Tool[] = [
  {
    name: 'cauta_in_biblioteca',
    description: 'Caută în biblioteca IC (protocoale, ghiduri, rețete, lecții, fișe, cartea IC, deciziile de program). Întoarce cele mai potrivite fragmente, cu titlul documentului și id-ul lui.',
    input_schema: {
      type: 'object',
      properties: {
        cuvinte: { type: 'string', description: 'Cuvintele de căutat, în română (ex. „magneziu somn”, „detox 21 zile ce mananc”, „SIBO dieta”).' },
        cate: { type: 'integer', description: 'Câte fragmente (implicit 8, maxim 15).' },
      },
      required: ['cuvinte'],
    },
  },
  {
    name: 'citeste_din_document',
    description: 'Citește fragmente consecutive dintr-un document al bibliotecii, ca să vezi contextul complet al unui rezultat.',
    input_schema: {
      type: 'object',
      properties: {
        doc_id: { type: 'string' },
        de_la: { type: 'integer', description: 'Numărul fragmentului de la care citești (0 = începutul).' },
        cate: { type: 'integer', description: 'Câte fragmente (implicit 4, maxim 8).' },
      },
      required: ['doc_id'],
    },
  },
]

const UNEALTA_RASPUNS: Anthropic.Tool = {
  name: 'propune_raspuns_client',
  description: 'Propune răspunsul complet pentru client, gata de trimis. Un om din echipă îl citește, îl poate edita și îl trimite.',
  input_schema: {
    type: 'object',
    properties: {
      text: { type: 'string', description: 'Mesajul pentru client, cu „Surse:” pe ultimul rând.' },
      de_verificat: { type: 'boolean', description: 'true dacă atinge analizele lui, medicamente sau un simptom nou ori îngrijorător.' },
      nota_echipa: { type: 'string', description: 'Pentru echipă, nu pentru client: ce trebuie verificat sau ce ai presupus.' },
    },
    required: ['text'],
  },
}

export const UNELTE_TABLA: Anthropic.Tool[] = [
  {
    name: 'citeste_atasament',
    description: 'Citește conținutul unui atașament de pe cardurile clientului (PDF sau poză), după id-ul din listă.',
    input_schema: { type: 'object', properties: { id: { type: 'string' } }, required: ['id'] },
  },
  {
    name: 'propune_comentariu',
    description: 'Propune un comentariu pe un card al clientului. Omul îl citește și decide dacă îl adaugă.',
    input_schema: {
      type: 'object',
      properties: { cardId: { type: 'string', description: 'Id-ul cardului, din date.' }, text: { type: 'string' } },
      required: ['cardId', 'text'],
    },
  },
  {
    name: 'propune_checklist',
    description: 'Propune elemente de checklist pe un card al clientului.',
    input_schema: {
      type: 'object',
      properties: { cardId: { type: 'string' }, elemente: { type: 'array', items: { type: 'string' } } },
      required: ['cardId', 'elemente'],
    },
  },
  {
    name: 'creeaza_document',
    description: 'Creează un document complet în Markdown (titluri cu #, liste, tabele, **bold**). Omul îl poate salva ca card nou în lista clientului, descărca în Word sau copia.',
    input_schema: {
      type: 'object',
      properties: { titlu: { type: 'string' }, continut: { type: 'string', description: 'Documentul întreg, în Markdown.' } },
      required: ['titlu', 'continut'],
    },
  },
]

// ─────────────────────────────── biblioteca ───────────────────────────────

const STOP = new Set('si sau dar care este sunt fost fie pentru prin intre dupa inainte despre cum cand unde daca nu mai foarte poate pot trebuie ceva cineva acest aceasta acesta aceste acestor ale lui lor sale sau unei unui unor din pe la cu de in ca se sa ma ne va le il o un una cei cele cel cea asa tot toate toti mult multe putin are avea am ai au e fi face fac zice spune vreau vrea ce cat ar fi fara spre catre iar ori doar chiar inca deja acum aici acolo'.split(' '))
const simplu = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

export function interogare(q: string): string | null {
  const cuv = Array.from(new Set((simplu(q).match(/[a-z0-9]+/g) ?? []).filter(w => w.length >= 3 && !STOP.has(w)))).slice(0, 14)
  if (!cuv.length) return null
  // rădăcini aproximative: „magneziul”, „magneziului” → „magnezi:*”
  return cuv.map(w => (w.length > 6 ? w.slice(0, w.length - 2) : w) + ':*').join(' | ')
}

// Clientul de service fără cookie-urile utilizatorului: funcția avic_cauta se poate rula doar ca service_role.
let pur: SB | null = null
function serviciuPur() {
  if (!pur) pur = clientPur(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } }) as unknown as SB
  return pur
}

async function cautaBiblioteca(_sb: SB, cuvinte: string, cate: number, folosite: Map<string, Sursa>) {
  const q = interogare(cuvinte)
  if (!q) return 'Căutarea are nevoie de cuvinte mai concrete.'
  const { data, error } = await serviciuPur().rpc('avic_cauta', { q, n: Math.min(Math.max(cate || 8, 1), 15) })
  if (error) return `Biblioteca nu a răspuns (${error.message}).`
  const rez = (data ?? []) as { doc_id: string; ord: number; titlu: string; categorie: string | null; url: string | null; text: string }[]
  if (!rez.length) return 'Niciun rezultat în bibliotecă pentru aceste cuvinte. Încearcă sinonime sau termeni mai simpli.'
  for (const r of rez) if (!folosite.has(r.doc_id)) folosite.set(r.doc_id, { url: r.url ?? '', titlu: `Biblioteca IC: ${r.titlu}` })
  return rez.map(r => `[doc_id ${r.doc_id} · fragmentul ${r.ord}] ${r.titlu}${r.categorie ? ` (${r.categorie})` : ''}\n${r.text}`).join('\n\n---\n\n')
}

async function citesteDocument(sb: SB, docId: string, deLa: number, cate: number) {
  const { data: doc } = await sb.from('avic_docs').select('titlu, categorie').eq('id', docId).single()
  if (!doc) return 'Documentul nu există în bibliotecă.'
  const start = Math.max(0, deLa || 0)
  const n = Math.min(Math.max(cate || 4, 1), 8)
  const { data } = await sb.from('avic_fragmente').select('ord, text').eq('doc_id', docId).gte('ord', start).lt('ord', start + n).order('ord')
  const { count } = await sb.from('avic_fragmente').select('id', { count: 'exact', head: true }).eq('doc_id', docId)
  if (!data?.length) return `Documentul „${doc.titlu}” nu are fragmente de la ${start}. Are ${count ?? 0} fragmente.`
  return `„${doc.titlu}” — fragmentele ${start}–${start + data.length - 1} din ${count ?? '?'}:\n\n` + data.map(f => f.text).join('\n\n')
}

// ─────────────────────────────── contextul clientului ───────────────────────────────

/** Ultimele mesaje private dintre client și echipă, din Mesaje. */
async function mesajeleClientului(sb: SB, profileId: string, limita = 40) {
  const { data: conv } = await sb.from('conversations').select('id')
    .or(`participant_a_id.eq.${profileId},participant_b_id.eq.${profileId},user_id.eq.${profileId}`)
  const ids = (conv ?? []).map(c => c.id)
  if (!ids.length) return ''
  const { data: msg } = await sb.from('private_messages').select('sender_id, content, created_at')
    .in('conversation_id', ids).order('created_at', { ascending: false }).limit(limita)
  if (!msg?.length) return ''
  return `## Mesajele din aplicație dintre client și echipă (ultimele ${msg.length}, cele mai vechi primele)\n` +
    [...msg].reverse().map(m => `- ${String(m.created_at).slice(0, 16).replace('T', ' ')} ${m.sender_id === profileId ? 'CLIENTUL' : 'echipa'}: ${scurt(m.content, 1500)}`).join('\n')
}

async function profilSiRapoarte(sb: SB, profileId: string) {
  const de30 = new Date(Date.now() - 30 * 86_400_000).toISOString().slice(0, 10)
  const [{ data: p }, { data: rap }] = await Promise.all([
    sb.from('profiles').select('name, week, app_start_date, flags, protocols, active').eq('id', profileId).single(),
    sb.from('daily_reports').select('date, sliders, symptoms, checks, note').eq('user_id', profileId).gte('date', de30).order('date', { ascending: false }),
  ])
  const parti: string[] = []
  if (p) {
    const flags = p.flags ? Object.entries(p.flags).filter(([, v]) => v).map(([k]) => k).join(', ') : ''
    parti.push([`## Profilul din aplicație`,
      `Nume: ${p.name ?? '—'} · Săptămâna din program: ${p.week ?? '—'} din 24 · Data de start: ${p.app_start_date ?? 'necompletată'} · Activ: ${p.active === false ? 'nu' : 'da'}`,
      flags ? `Protocoale bifate: ${flags}` : '', p.protocols?.length ? `Protocoale active: ${p.protocols.join(', ')}` : ''].filter(Boolean).join('\n'))
  }
  parti.push(rap?.length ? `## Rapoartele zilnice, ultimele 30 de zile (${rap.length})\n` + rap.map(r => {
    const s = r.sliders ? Object.entries(r.sliders).map(([k, v]) => `${k} ${v}`).join(', ') : ''
    const simpt = Array.isArray(r.symptoms) ? r.symptoms.map((x: { name?: string; intensity?: number }) => x?.name + (x?.intensity != null ? ` ${x.intensity}` : '')).filter(Boolean).join(', ') : ''
    const ch = r.checks as { movement?: boolean; steps?: number; total_water_ml?: number } | null
    const extra = ch ? [ch.movement ? 'mișcare' : '', ch.steps ? `${ch.steps} pași` : '', ch.total_water_ml ? `${ch.total_water_ml} ml apă` : ''].filter(Boolean).join(', ') : ''
    return `- ${r.date}: ${s}${simpt ? ` · simptome: ${simpt}` : ''}${extra ? ` · ${extra}` : ''}${r.note ? ` · notă: „${scurt(r.note, 300)}”` : ''}`
  }).join('\n') : '## Rapoartele zilnice: niciun raport în ultimele 30 de zile.')
  return { profil: p, text: parti.join('\n\n') }
}

export interface Atasament { id: string; card_id: string; name: string; mime: string | null; storage_path: string | null; url: string | null; created_at: string }

export async function construiesteContext(sb: SB, listId: string, focusCardId: string | null, faraMesaje = false) {
  const { data: lista } = await sb.from('tabla_lists').select('id, name, profile_id').eq('id', listId).single()
  if (!lista) return null
  const { data: carduri } = await sb.from('tabla_cards')
    .select('id, title, description, created_at, due, due_done, assignee_id, label_ids, review_state, review_note, review_reply')
    .eq('list_id', listId).eq('archived', false).order('position').limit(120)
  const ids = (carduri ?? []).map(c => c.id)
  const [{ data: check }, { data: coment }, { data: atas }, { data: echipa }] = await Promise.all([
    ids.length ? sb.from('tabla_checklist_items').select('card_id, text, done').in('card_id', ids).order('position') : Promise.resolve({ data: [] as { card_id: string; text: string; done: boolean }[] }),
    ids.length ? sb.from('tabla_comments').select('card_id, author_id, body, created_at').in('card_id', ids).order('created_at', { ascending: false }).limit(300) : Promise.resolve({ data: [] as { card_id: string; author_id: string | null; body: string; created_at: string }[] }),
    ids.length ? sb.from('tabla_attachments').select('id, card_id, name, mime, storage_path, url, created_at').in('card_id', ids).order('created_at', { ascending: false }) : Promise.resolve({ data: [] as Atasament[] }),
    sb.from('profiles').select('id, name, email').eq('role', 'admin'),
  ])
  const nume = (id: string | null) => {
    const p = (echipa ?? []).find(x => x.id === id)
    return p ? (p.name || p.email.split('@')[0]) : id ? 'cineva din echipă' : 'Trello'
  }

  const parti: string[] = []
  parti.push(`AZI: ${new Date().toISOString().slice(0, 10)}. CLIENTUL (lista din Tabla): „${lista.name}”.`)
  if (lista.profile_id) {
    parti.push((await profilSiRapoarte(sb, lista.profile_id)).text)
    if (!faraMesaje) { const m = await mesajeleClientului(sb, lista.profile_id); if (m) parti.push(m) }
  } else {
    parti.push('Lista nu e legată de un cont de cursant, deci nu există profil, rapoarte și mesaje din aplicație.')
  }

  const ordonate = [...(carduri ?? [])].sort((a, b) => (a.id === focusCardId ? -1 : b.id === focusCardId ? 1 : 0))
  parti.push(`## Cardurile clientului din Tabla (${ordonate.length})` + (focusCardId ? `\nConversația a fost deschisă de pe cardul ${focusCardId}; „acest card” înseamnă el.` : ''))
  for (const c of ordonate) {
    const ch = (check ?? []).filter(x => x.card_id === c.id)
    const co = (coment ?? []).filter(x => x.card_id === c.id).slice(0, 15)
    const at = (atas ?? []).filter(x => x.card_id === c.id)
    parti.push([
      `### ${c.title}  [cardId: ${c.id}]`,
      `Creat ${zi(c.created_at)}${c.due ? ` · termen ${zi(c.due)}${c.due_done ? ' (făcut)' : ''}` : ''}${c.assignee_id ? ` · responsabil ${nume(c.assignee_id)}` : ''}${c.review_state && c.review_state !== 'none' ? ` · verificare: ${c.review_state}` : ''}`,
      scurt(c.description, c.id === focusCardId ? 15000 : 4000) || '(fără descriere)',
      c.review_note ? `Cererea de verificare: „${scurt(c.review_note, 500)}”${c.review_reply ? `; răspuns: „${scurt(c.review_reply, 500)}”` : ''}` : '',
      ch.length ? `Checklist: ${ch.map(x => `[${x.done ? 'x' : ' '}] ${x.text}`).join(' · ')}` : '',
      at.length ? `Atașamente: ${at.map(a => `${a.name} (${zi(a.created_at)}, ${a.storage_path ? (a.mime || 'fișier') : 'link'}, id ${a.id})`).join('; ')}` : '',
      co.length ? `Comentarii:\n${co.map(x => `- ${zi(x.created_at)} ${nume(x.author_id)}: ${scurt(x.body, 800)}`).join('\n')}` : '',
    ].filter(Boolean).join('\n'))
  }

  let context = parti.join('\n\n')
  if (context.length > MAX_CONTEXT) context = context.slice(0, MAX_CONTEXT) + '\n…(context tăiat; cele mai vechi carduri lipsesc)'
  return { lista, context, atasamente: (atas ?? []) as Atasament[], carduri: new Set(ids) }
}

/** Contextul pentru o ciornă din Mesaje: dosarul din Tabla, dacă există, altfel profilul și rapoartele. */
export async function contextPentruClient(sb: SB, profileId: string) {
  const { data: liste } = await sb.from('tabla_lists').select('id').eq('profile_id', profileId).eq('archived', false).limit(1)
  if (liste?.length) {
    const ctx = await construiesteContext(sb, liste[0].id, null, true)
    if (ctx) return ctx
  }
  const { profil, text } = await profilSiRapoarte(sb, profileId)
  return {
    lista: null, atasamente: [] as Atasament[], carduri: new Set<string>(),
    context: `AZI: ${new Date().toISOString().slice(0, 10)}. CLIENTUL: ${profil?.name ?? '—'} (nu are încă dosar în Tabla).\n\n${text}`,
  }
}

async function citesteAtasament(sb: SB, id: string, permise: Atasament[]): Promise<Anthropic.ToolResultBlockParam['content']> {
  const a = permise.find(x => x.id === id)
  if (!a) return 'Atașamentul nu există pe cardurile acestui client.'
  if (!a.storage_path) return `E un link, nu un fișier: ${a.url}. Dacă e o pagină publică, o poți citi cu web_fetch.`
  const mime = (a.mime || '').toLowerCase()
  const ePdf = mime === 'application/pdf' || /\.pdf$/i.test(a.name)
  const imagine = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'].find(t => t === mime) ||
    (/\.jpe?g$/i.test(a.name) ? 'image/jpeg' : /\.png$/i.test(a.name) ? 'image/png' : /\.webp$/i.test(a.name) ? 'image/webp' : null)
  if (!ePdf && !imagine) return `Nu pot citi acest tip de fișier (${a.name}). Pot citi PDF-uri și poze.`
  const { data, error } = await sb.storage.from('tabla').download(a.storage_path)
  if (error || !data) return 'Fișierul nu a putut fi descărcat.'
  const buf = Buffer.from(await data.arrayBuffer())
  if (buf.length > MAX_FISIER) return `Fișierul e prea mare (${Math.round(buf.length / 1e6)} MB).`
  const b64 = buf.toString('base64')
  if (ePdf) return [{ type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64 }, title: a.name }]
  return [{ type: 'image', source: { type: 'base64', media_type: imagine as 'image/jpeg', data: b64 } }, { type: 'text', text: a.name }]
}

// ─────────────────────────────── bucla ───────────────────────────────

export interface Rulare {
  sb: SB
  model: string
  adanc: boolean
  sistem: string
  context: string
  messages: Anthropic.MessageParam[]
  atasamente: Atasament[]
  carduri: Set<string>
  focus: string | null
  /** true în Tabla: propuneri de comentarii, checklist, documente */
  cuTabla: boolean
  pornit: number
}

export async function ruleaza(r: Rulare) {
  const propuneri: Propunere[] = []
  const surse: Sursa[] = []
  const biblioteca = new Map<string, Sursa>()
  const texte: string[] = []
  const tok = { intrare: 0, iesire: 0, scrieCache: 0, citesteCache: 0, cautari: 0 }
  let eroare: string | null = null
  const unelte: Anthropic.Tool[] = [
    { type: 'web_search_20260209', name: 'web_search', max_uses: r.adanc ? 8 : 5 } as unknown as Anthropic.Tool,
    { type: 'web_fetch_20260209', name: 'web_fetch', max_uses: r.adanc ? 8 : 5, max_content_tokens: 15000 } as unknown as Anthropic.Tool,
    ...UNELTE_BIBLIOTECA,
    UNEALTA_RASPUNS,
    ...(r.cuTabla ? UNELTE_TABLA : [UNELTE_TABLA[0]]),
  ]
  const messages = r.messages

  try {
    for (let pas = 0; pas < 14; pas++) {
      const ramas = TERMEN_MS - (Date.now() - r.pornit)
      if (ramas < 15_000) { texte.push('(M-am oprit aici ca să nu depășesc timpul. Întrebați din nou ca să continui.)'); break }
      const res = await client.messages.create({
        model: r.model,
        max_tokens: r.adanc ? 16000 : 12000,
        system: [
          { type: 'text', text: r.sistem },
          { type: 'text', text: `DATELE CLIENTULUI:\n\n${r.context}`, cache_control: { type: 'ephemeral' } },
        ],
        tools: unelte,
        messages,
      }, { signal: AbortSignal.timeout(ramas) })

      const u = res.usage as unknown as { input_tokens?: number; output_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; server_tool_use?: { web_search_requests?: number } }
      tok.intrare += u.input_tokens ?? 0
      tok.iesire += u.output_tokens ?? 0
      tok.scrieCache += u.cache_creation_input_tokens ?? 0
      tok.citesteCache += u.cache_read_input_tokens ?? 0
      tok.cautari += u.server_tool_use?.web_search_requests ?? 0
      for (const b of res.content) {
        if (b.type === 'text') {
          if (b.text.trim()) texte.push(b.text.trim())
          const cit = (b as unknown as { citations?: { url?: string; title?: string }[] }).citations
          for (const c of cit ?? []) if (c.url && !surse.some(s => s.url === c.url)) surse.push({ url: c.url, titlu: c.title || c.url })
        }
      }
      const cereri = res.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use')
      if (res.stop_reason === 'pause_turn') { messages.push({ role: 'assistant', content: res.content }); continue }
      if (res.stop_reason !== 'tool_use' || !cereri.length) break

      messages.push({ role: 'assistant', content: res.content })
      const rezultate: Anthropic.ToolResultBlockParam[] = []
      for (const c of cereri) {
        const inp = c.input as Record<string, unknown>
        let rez: Anthropic.ToolResultBlockParam['content'] = 'Propunerea a fost arătată omului; el decide ce face cu ea.'
        if (c.name === 'cauta_in_biblioteca') {
          rez = await cautaBiblioteca(r.sb, String(inp.cuvinte ?? ''), Number(inp.cate) || 8, biblioteca)
        } else if (c.name === 'citeste_din_document') {
          rez = await citesteDocument(r.sb, String(inp.doc_id ?? ''), Number(inp.de_la) || 0, Number(inp.cate) || 4)
        } else if (c.name === 'citeste_atasament') {
          rez = await citesteAtasament(r.sb, String(inp.id ?? ''), r.atasamente)
        } else if (c.name === 'propune_raspuns_client' && typeof inp.text === 'string') {
          propuneri.push({ tip: 'raspuns', text: inp.text.slice(0, 12000), deVerificat: inp.de_verificat === true, notaEchipa: typeof inp.nota_echipa === 'string' ? inp.nota_echipa.slice(0, 2000) : undefined })
        } else if (c.name === 'propune_comentariu' && typeof inp.text === 'string') {
          const cardId = typeof inp.cardId === 'string' && r.carduri.has(inp.cardId) ? inp.cardId : r.focus
          propuneri.push({ tip: 'comentariu', cardId, text: inp.text.slice(0, 10000) })
        } else if (c.name === 'propune_checklist' && Array.isArray(inp.elemente)) {
          const cardId = typeof inp.cardId === 'string' && r.carduri.has(inp.cardId) ? inp.cardId : r.focus
          const el = inp.elemente.filter((x): x is string => typeof x === 'string' && !!x.trim()).map(x => x.trim().slice(0, 300)).slice(0, 30)
          if (el.length) propuneri.push({ tip: 'checklist', cardId, elemente: el })
        } else if (c.name === 'creeaza_document' && typeof inp.continut === 'string') {
          propuneri.push({ tip: 'document', titlu: String(inp.titlu ?? 'Document').slice(0, 150), text: inp.continut.slice(0, 60000) })
        } else {
          rez = 'Unealtă necunoscută.'
        }
        rezultate.push({ type: 'tool_result', tool_use_id: c.id, content: rez })
      }
      messages.push({ role: 'user', content: rezultate })
    }
  } catch (e) {
    console.error('avic', e)
    const detaliu = e instanceof Error ? e.message.slice(0, 300) : String(e)
    eroare = /credit balance/i.test(detaliu)
      ? 'Contul API Anthropic al aplicației nu mai are credit. Administratorul îl reîncarcă din console.anthropic.com → Plans & Billing, apoi întrebarea se poate trimite din nou.'
      : e instanceof Anthropic.APIError && e.status === 429
      ? 'Prea multe cereri deodată. Încercați din nou peste un minut.'
      : `Asistentul nu a putut răspunde acum. Încercați din nou. (${detaliu})`
  }

  const pr = PRET[r.model.includes('opus') ? 'opus' : r.model.includes('haiku') ? 'haiku' : 'sonnet']
  const cost = (tok.intrare * pr.in + tok.iesire * pr.out + tok.scrieCache * pr.scrieCache + tok.citesteCache * pr.citesteCache) / 1e6 + tok.cautari * PRET_CAUTARE
  console.log('avic cost', r.model, JSON.stringify(tok), cost.toFixed(4))
  // din bibliotecă păstrăm doar documentele numite în răspuns sau în propuneri
  const tot = simplu([...texte, ...propuneri.map(p => p.text ?? '')].join('\n'))
  const dinBiblioteca = Array.from(biblioteca.values()).filter(s => {
    const t = simplu(s.titlu.replace('Biblioteca IC: ', '')).replace(/\.(pdf|docx?|txt)$/, '').replace(/[_-]+/g, ' ').trim()
    return t.length >= 4 && tot.includes(t.slice(0, 25))
  })
  return { texte, propuneri, surse: [...dinBiblioteca, ...surse], tok, cost: Number(cost.toFixed(4)), eroare }
}

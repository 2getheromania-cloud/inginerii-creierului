import Link from 'next/link'
import { redirect } from 'next/navigation'
import type { ReactNode } from 'react'
import { createClient } from '@/lib/supabase/server'
import { getOrCreateProfile } from '@/lib/supabase/profile'
import Navbar from '@/components/layout/Navbar'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Ghidul echipei — Tabla și Asistentul Virtual IC' }

function Sectiune({ id, nr, titlu, children }: { id: string; nr: number; titlu: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 rounded-2xl bg-white border border-gray-200 p-5 sm:p-6 space-y-3">
      <h2 className="text-lg font-bold text-gray-900"><span className="text-teal-700">{nr}.</span> {titlu}</h2>
      <div className="text-sm text-gray-700 leading-relaxed space-y-3">{children}</div>
    </section>
  )
}
const Pas = ({ children }: { children: ReactNode }) => <li className="pl-1">{children}</li>
const Buton = ({ children, rosu }: { children: ReactNode; rosu?: boolean }) => (
  <span className={`inline-block rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ${rosu ? 'bg-red-600 text-white' : 'bg-teal-50 text-teal-800 border border-teal-200'}`}>{children}</span>
)
const Exemplu = ({ children }: { children: ReactNode }) => (
  <li className="rounded-lg bg-gray-50 border border-gray-100 px-3 py-2 italic text-gray-800">„{children}”</li>
)

const CUPRINS = [
  ['tabla', 'Tabla pe scurt'],
  ['cardul', 'Ce faceți pe un card'],
  ['asistent', 'Asistentul Virtual IC: cum îl deschideți'],
  ['ce-vede', 'Ce vede și ce poate face'],
  ['propuneri', 'Propunerile: comentarii, checklist, documente'],
  ['mesaje', 'Răspunsuri pentru clienți, direct în Mesaje'],
  ['caz-greu', 'Butonul roșu „Caz greu”'],
  ['exemple', 'Întrebări care merg bine'],
  ['reguli', 'Reguli obligatorii'],
  ['cercetare', 'Cercetare: întrebări fără un client anume'],
  ['cost', 'Cum folosim asistentul cu cap'],
  ['probleme', 'Dacă ceva nu merge'],
] as const

export default async function GhidTabla() {
  const supabase = createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) redirect('/')
  const profile = await getOrCreateProfile(user.id, user.email!)
  if (!profile || profile.role !== 'admin') redirect('/dashboard')

  return (
    <div className="min-h-[100dvh] bg-gray-50">
      <Navbar profile={profile} />
      <main className="max-w-3xl mx-auto px-4 py-8 space-y-5">
        <div className="space-y-2">
          <Link href="/admin/tabla" className="text-xs text-sky-700 hover:underline">← Înapoi la Tabla</Link>
          <h1 className="text-2xl font-bold text-gray-900">Ghidul echipei: Tabla și Asistentul Virtual IC</h1>
          <p className="text-sm text-gray-600">Cum lucrăm pe clienți în aplicație. Citiți-l o dată de la cap la coadă; apoi îl folosiți ca fișă când aveți o nelămurire.</p>
        </div>

        <nav className="rounded-2xl bg-teal-50/60 border border-teal-100 p-4">
          <div className="text-xs font-semibold text-teal-900 mb-2">Cuprins</div>
          <ol className="grid sm:grid-cols-2 gap-x-4 gap-y-1 text-sm list-decimal list-inside">
            {CUPRINS.map(([id, t]) => <li key={id}><a href={`#${id}`} className="text-teal-800 hover:underline">{t}</a></li>)}
          </ol>
        </nav>

        <Sectiune id="tabla" nr={1} titlu="Tabla pe scurt">
          <ul className="list-disc pl-5 space-y-1.5">
            <li><b>Fiecare listă (coloană) este un client.</b> Cardurile din ea sunt tot ce ține de el: fișa, PFI-ul, analizele, ședințele, scrisorile.</li>
            <li>Mutați cardurile prin tragere, între liste sau în altă ordine.</li>
            <li><Buton>👤 Ale mele</Buton> arată doar cardurile la care sunteți responsabil. Începeți ziua de aici.</li>
            <li><Buton>🗄 Arhivă</Buton> are listele și cardurile arhivate. Nimic arhivat nu se pierde; se poate recupera.</li>
            <li>Ce scrie un coleg apare la dumneavoastră pe loc, fără reîncărcarea paginii.</li>
          </ul>
        </Sectiune>

        <Sectiune id="cardul" nr={2} titlu="Ce faceți pe un card">
          <ul className="list-disc pl-5 space-y-1.5">
            <li><b>Descrierea</b>: situația de bază, care se schimbă rar. Pe cardul „🩺 Analize” are secțiunile <i>Făcute</i>, <i>Urmează</i> și <i>De repetat</i>: țineți-le la zi, cu data.</li>
            <li><b>Checklist</b>: pașii de bifat. Bifați imediat ce ați făcut un pas, ca să vadă și colegii.</li>
            <li><b>Comentarii</b>: tot ce s-a întâmplat, în ordine: ce ați discutat, ce ați trimis, ce a răspuns clientul. Scrieți scurt și cu data.</li>
            <li><b>Atașamente</b>: analizele și documentele clientului (PDF, poze, Word). Se deschid doar pentru echipă.</li>
            <li><b>Responsabil și termen</b>: cine se ocupă și până când. Fără responsabil, cardul nu e al nimănui.</li>
            <li><Buton>Cere verificarea</Buton>: înainte să trimiteți clientului o interpretare medicală, mai ales în primele luni. Un coleg verifică și răspunde pe card.</li>
          </ul>
        </Sectiune>

        <Sectiune id="asistent" nr={3} titlu="Asistentul Virtual IC: cum îl deschideți">
          <ol className="list-decimal pl-5 space-y-1.5">
            <Pas>În Tabla, apăsați <Buton>✨</Buton> de lângă numele clientului. Sau, dintr-un card deschis, apăsați <Buton>✨ Asistent Virtual IC</Buton>: atunci asistentul știe că vorbiți despre acel card.</Pas>
            <Pas>Se deschide pagina de lucru a clientului. În stânga sunt conversațiile salvate; le vede toată echipa.</Pas>
            <Pas>Scrieți întrebarea jos și apăsați <Buton>Trimite</Buton> (sau Enter; Shift+Enter face rând nou).</Pas>
            <Pas>Sub casetă puteți alege <b>Cardul în discuție</b>, dacă întrebarea e despre un card anume.</Pas>
            <Pas>Pentru un subiect nou, apăsați <Buton>+ Conversație nouă</Buton>. Pentru continuarea aceluiași subiect, rămâneți în conversația deschisă.</Pas>
          </ol>
          <p className="text-gray-500">Răspunsul vine de obicei în 10–30 de secunde. Când citește analize sau caută pe internet, poate dura 1–3 minute: nu închideți pagina.</p>
        </Sectiune>

        <Sectiune id="ce-vede" nr={4} titlu="Ce vede și ce poate face">
          <p><b>Vede</b>, la fiecare întrebare:</p>
          <ul className="list-disc pl-5 space-y-1">
            <li>toate cardurile clientului: descrieri, checklist-uri, comentarii și numele atașamentelor;</li>
            <li>profilul clientului din aplicație și rapoartele zilnice din ultimele 30 de zile (energie, somn, stres, digestie, simptome, note);</li>
            <li><b>tot ce a scris clientul în aplicație</b>: mesajele private cu oricine din echipă, mesajele lui din Comunitate și ce a completat în fișe (Cele 7 Etape);</li>
            <li>documentele clientului din secțiunea Documente (analize, PFI), pe care le poate și citi (PDF, Word, poze).</li>
          </ul>
          <p className="rounded-lg bg-amber-50 border border-amber-100 px-3 py-2 text-amber-900">Dacă pagina asistentului spune că lista nu e legată de contul clientului: în Tabla, meniul <b>⋯</b> al listei → „Cursantul acestei liste” → alegeți clientul.</p>
          <p><b>Poate:</b></p>
          <ul className="list-disc pl-5 space-y-1">
            <li>să rezume situația, să găsească o informație într-un dosar lung, să compare perioade;</li>
            <li>să caute în <b>biblioteca IC</b>: protocoalele și ghidurile din Drive, listele de suplimente, rețetele, zilele de wellness, lecțiile și fișele, scripturile Cele 7 Etape și cartea „Corpul nu citește Facebook”. Ce scrie acolo e linia echipei;</li>
            <li>să citească analizele și documentele atașate (PDF, Word, poze);</li>
            <li>să caute pe internet studii și ghiduri, cu sursele afișate sub răspuns;</li>
            <li>să scrie documente întregi: PFI, plan pe lună, pregătirea ședinței, scrisoare pentru client, listă de analize.</li>
          </ul>
          <p>Profilul, rapoartele, mesajele, fișele și documentele le vede doar dacă lista din Tabla e legată de contul clientului (vezi mai jos); în Mesaje le vede întotdeauna.</p>
          <p><b>PFI-ul clientului îl citește primul</b>, înainte de orice răspuns: recomandările și resursele din PFI au prioritate. Țineți PFI-ul la zi pe card sau în Documente, cu „PFI” în nume.</p>
          <p><b>Nu poate</b> citi fișiere Excel și nu vede pozele trimise în chat, ci doar că a fost trimisă o poză. Citește PDF, Word (.docx) și poze atașate.</p>
        </Sectiune>

        <Sectiune id="propuneri" nr={5} titlu="Propunerile: comentarii, checklist, documente">
          <p>Asistentul <b>nu scrie nimic singur în Tabla</b>. Când e util, pune sub răspuns o propunere, pe care o citiți și decideți:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li><b>💬 Comentariu propus</b>: verificați cardul ales și apăsați <Buton>Adaugă comentariul</Buton>. Comentariul apare pe numele dumneavoastră, cu mențiunea „Propus de Asistentul Virtual IC”.</li>
            <li><b>☑️ Checklist propus</b>: <Buton>Adaugă în checklist</Buton> pune pașii pe cardul ales.</li>
            <li><b>📄 Document</b>: <Buton>Salvează ca card nou</Buton> îl pune pe un card nou în lista clientului; <Buton>Descarcă Word</Buton> îl descarcă pentru editare sau trimis; <i>Copiază</i> îl pune în clipboard.</li>
          </ul>
          <p>Ce adăugați devine al dumneavoastră: citiți tot înainte să apăsați. Dacă ceva nu e corect, cereți în chat corectura („scoate paragraful despre X”, „fă-l mai scurt”) sau adăugați și corectați direct pe card.</p>
        </Sectiune>

        <Sectiune id="mesaje" nr={6} titlu="Răspunsuri pentru clienți, direct în Mesaje">
          <p>Când un client vă scrie o întrebare în aplicație, nu mai trebuie să căutați singuri răspunsul:</p>
          <ol className="list-decimal pl-5 space-y-1.5">
            <Pas>Deschideți conversația cu clientul în <b>Mesaje</b> (sau în fișa lui de cursant).</Pas>
            <Pas>Apăsați <Buton>✨ Răspuns AVIC</Buton>, deasupra casetei de scris. Opțional, scrieți indicații („scurt”, „insistă pe somn”).</Pas>
            <Pas>Apăsați <Buton>Pregătește răspunsul</Buton>. Asistentul citește conversația, dosarul clientului, biblioteca IC și studiile; durează 30 de secunde – 2 minute.</Pas>
            <Pas>Ciorna apare în caseta de scris. <b>Citiți-o și editați-o</b>, apoi apăsați Trimite. Nimic nu pleacă singur.</Pas>
          </ol>
          <p className="rounded-lg bg-amber-50 border border-amber-100 px-3 py-2 text-amber-900">Dacă apare <b>⚠️ De verificat</b> (analize, medicamente, simptom nou), ciorna trece întâi pe la medicul echipei.</p>
          <p>Același lucru îl puteți cere și în chatul din Tabla: „Clientul a întrebat … Scrie-i răspunsul.” Primiți „✉️ Răspuns pentru client”, pe care îl copiați în Mesaje.</p>
        </Sectiune>

        <Sectiune id="caz-greu" nr={7} titlu="Butonul roșu „Caz greu”">
          <p>Lângă <Buton>Trimite</Buton> este <Buton rosu>🔴 Caz greu</Buton>. Trimite întrebarea unui model mai atent, pentru analiză aprofundată. Durează mai mult și e mai scump, de aceea îl păstrăm pentru cazurile care chiar îl cer.</p>
          <p><b>Folosiți-l</b> pentru: istoric lung de analize, mai multe afecțiuni care se influențează, rezultate contradictorii, pregătirea unei decizii importante sau a unui PFI complex.</p>
          <p><b>Nu-l folosiți</b> pentru: rezumate, „ce s-a făcut săptămâna trecută”, texte scurte, reformulări.</p>
        </Sectiune>

        <Sectiune id="exemple" nr={8} titlu="Întrebări care merg bine">
          <p>Cu cât spuneți mai clar ce vreți și pentru ce, cu atât răspunsul e mai bun.</p>
          <ul className="space-y-2">
            <Exemplu>Rezumă situația clientului: ce s-a făcut, ce urmează, ce întârzie.</Exemplu>
            <Exemplu>Citește analizele din 22.09 și pe cele din decembrie și fă un tabel cu valorile care s-au schimbat.</Exemplu>
            <Exemplu>Ce arată rapoartele zilnice din ultimele 2 săptămâni la somn și digestie? Există o legătură cu zilele cu stres mare?</Exemplu>
            <Exemplu>Pregătește-mi ședința de joi: 5 întrebări pentru client și ce trebuie verificat din checklist.</Exemplu>
            <Exemplu>Scrie un document cu planul pe luna următoare, în stilul PFI-ului existent.</Exemplu>
            <Exemplu>Ce spun studiile despre magneziu și somn? Dă-mi verdictul după Filtrul IC, cu surse.</Exemplu>
            <Exemplu>Propune un comentariu de situație la zi pe cardul cu analizele.</Exemplu>
          </ul>
        </Sectiune>

        <Sectiune id="reguli" nr={9} titlu="Reguli obligatorii">
          <ol className="list-decimal pl-5 space-y-1.5">
            <li><b>Asistentul poate greși.</b> Verificați cifrele și citatele înainte să le folosiți, mai ales valorile din analize.</li>
            <li><b>Nu diagnosticăm și nu schimbăm tratamente.</b> Deciziile medicale rămân la medicul curant al clientului.</li>
            <li><b>Interpretările pentru client trec prin <Buton>Cere verificarea</Buton></b> înainte de trimitere.</li>
            <li><b>Datele clienților rămân în aplicație.</b> Nu copiați analize, nume sau date de sănătate în ChatGPT, în Claude personal sau în alte aplicații. Pentru clienți folosiți doar Asistentul Virtual IC.</li>
            <li><b>Conversațiile sunt ale echipei.</b> Toți adminii le văd; scrieți profesional, ca într-un dosar.</li>
            <li>Dacă un client cere să nu se folosească asistentul pentru dosarul lui, spuneți-i lui Alin înainte de orice altă întrebare.</li>
          </ol>
        </Sectiune>

        <Sectiune id="cercetare" nr={10} titlu="Cercetare: întrebări fără un client anume">
          <p>Pentru întrebări generale, de studiu (ce spun studiile despre o substanță, o dietă, o analiză; ce spune linia IC; o fișă sau un material pentru clienți) folosiți pagina <Buton>🔬 Cercetare</Buton>, din meniul Clienți → Cercetare.</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>Asistentul caută în biblioteca IC și în studii, cu surse, și dă verdictul după Filtrul dovezilor IC. Răspunde ca unui profesionist: cu design, număr de participanți și mărimea efectului.</li>
            <li>Poate scrie documente întregi (ghid, fișă, rezumat de studii), pe care le descărcați în Word.</li>
            <li>Nu vede dosarul niciunui client. Pentru un client anume rămâne chatul din Tabla (✨ lângă numele lui).</li>
            <li>Conversațiile de aici sunt ale dumneavoastră: le găsiți în stânga și le puteți continua oricând.</li>
          </ul>
        </Sectiune>

        <Sectiune id="cost" nr={11} titlu="Cum folosim asistentul cu cap">
          <p>Asistentul se plătește la fiecare întrebare, după cât citește și cât scrie. Câteva obiceiuri îl țin eficient, fără să pierdeți nimic din calitate:</p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li><b>Puneți mai multe întrebări în aceeași conversație</b>, în loc să deschideți câte una nouă pentru fiecare: asistentul nu mai recitește tot dosarul de la zero.</li>
            <li>Pentru întrebări generale, fără un client anume, folosiți <b>Cercetare</b>: nu încarcă dosarul nimănui.</li>
            <li>Butonul roșu doar pentru cazurile grele.</li>
          </ul>
        </Sectiune>

        <Sectiune id="probleme" nr={12} titlu="Dacă ceva nu merge">
          <ul className="list-disc pl-5 space-y-1.5">
            <li><b>„Contul API nu mai are credit”</b>: anunțați-l pe Alin; după reîncărcare, trimiteți din nou întrebarea.</li>
            <li><b>„Prea multe cereri deodată”</b>: așteptați un minut și trimiteți din nou.</li>
            <li><b>Conexiunea s-a întrerupt</b>: reîncărcați pagina după un minut; răspunsul apare adesea în conversație.</li>
            <li><b>Spune că nu găsește o informație</b> care e pe un card: verificați că acel card nu e arhivat; dacă informația e doar într-un atașament, cereți-i să citească atașamentul respectiv.</li>
            <li><b>Nu vede rapoartele zilnice</b>: lista nu e legată de contul clientului (vezi punctul 4).</li>
          </ul>
        </Sectiune>

        <p className="text-center text-xs text-gray-400 pb-6">Întrebări despre aplicație: Alin. Ghid actualizat în decembrie 2026.</p>
      </main>
    </div>
  )
}

import type { Metadata } from 'next'
import { serif, sans } from '@/app/carte/corpul-nu-citeste-facebook/fonts'
import LegalFooter, { LEGAL } from '@/components/legal/LegalFooter'
import s from '@/app/carte/corpul-nu-citeste-facebook/carte.module.css'

export const metadata: Metadata = {
  title: 'Politica de confidențialitate — Inginerii Creierului',
  description: 'Ce date personale prelucrează Inginerii Creierului, de ce, cu cine le împarte, cât le păstrează și ce drepturi ai.',
}

const ACTUALIZAT = '24 decembrie 2026'
const EMAIL_DATE = 'microbiom@ingineriicreierului.ro'

export default function Confidentialitate() {
  const mail = <a className={s.link} href={`mailto:${EMAIL_DATE}`}>{EMAIL_DATE}</a>
  return (
    <div className={`${s.page} ${serif.variable} ${sans.variable}`}>
      <header className={s.top}>
        <div className={s.wrap}>
          <a className={s.mark} href="https://ingineriicreierului.ro" style={{ textDecoration: 'none' }}>
            <b>Inginerii</b> <span>Creierului</span>
          </a>
        </div>
      </header>

      <section className={s.section}>
        <div className={`${s.narrow} ${s.terms}`}>
          <p className={s.eyebrow}>Actualizat la {ACTUALIZAT}</p>
          <h1 className={s.h2}>Politica de confidențialitate</h1>
          <p>
            Aici explicăm ce date personale folosim când cumperi sau folosești produsele Inginerii Creierului și Psiholog
            Narcisa Ispas, de ce le folosim, cu cine le împărțim, cât timp le păstrăm și ce drepturi ai, conform Regulamentului
            (UE) 2016/679 („GDPR”). Politica se aplică site-urilor ingineriicreierului.ro, reconstruieste-te.ro și
            app.ingineriicreierului.ro, inclusiv aplicației Cântarul suplimentelor.
          </p>

          <h2>1. Cine răspunde de datele tale</h2>
          <p>
            Operatorul datelor este <strong>{LEGAL.firma}</strong>, cu sediul în {LEGAL.sediu}, Registrul Comerțului{' '}
            {LEGAL.regCom}, CUI {LEGAL.cui}. Pentru orice întrebare sau cerere legată de datele tale ne scrii la {mail} sau
            ne suni la 0773 902 185.
          </p>

          <h2>2. Ce date folosim și de ce</h2>
          <p>
            <strong>Comenzi și facturare.</strong> Numele, adresa de email, adresa și datele de facturare, produsul cumpărat,
            suma și data plății. Le folosim ca să îți livrăm ce ai cumpărat, să emitem factura și să răspundem la întrebări.
            Temei: executarea contractului (art. 6 alin. 1 lit. b GDPR) și obligațiile legale fiscale și contabile (lit. c).
            Datele cardului nu ajung la noi: le introduci direct pe pagina securizată a procesatorului de plăți, Stripe.
          </p>
          <p>
            <strong>Contul din aplicație.</strong> Adresa de email cu care te conectezi, progresul în programe și setările
            tale, ca să îți putem oferi accesul și conținutul cumpărat. Temei: executarea contractului.
          </p>
          <p>
            <strong>Programe live și de însoțire.</strong> Ce ne spui în formularele de înscriere și în întâlniri, inclusiv,
            dacă alegi să ni le spui, informații despre sănătate (de exemplu alergii, restricții alimentare sau nevoi
            speciale). Datele despre sănătate sunt date sensibile: le folosim doar cu acordul tău explicit (art. 9 alin. 2
            lit. a GDPR), doar pentru desfășurarea programului, le vede doar echipa care lucrează cu tine și îți poți retrage
            acordul oricând.
          </p>
          <p>
            <strong>Testele de simptome.</strong> Pe pagina ingineriicreierului.ro/teste.html completezi cinci chestionare
            de autoevaluare, înainte de ședința 1:1 și pe parcursul programului. Răspunsurile rămân în browserul tău până
            apeși „Trimite rezultatul echipei”. Abia atunci, și numai după ce bifezi acordul, primim numele, emailul, data,
            scorurile și simptomele bifate. Le folosim ca să pregătim ședința 1:1 și să urmărim progresul. Temei:
            consimțământul tău explicit (art. 6 alin. 1 lit. a și art. 9 alin. 2 lit. a GDPR). Păstrăm și dovada acordului:
            data, ora și versiunea textului la care ai spus „da”.
          </p>
          <p>
            <strong>Cântarul suplimentelor.</strong> Când folosești căutarea automată, trimitem numele produsului, linkul sau
            textul paginii pe care le introduci și pozele pe care le încarci (eticheta, ambalajul, un certificat) către
            Anthropic, firma care dezvoltă modelul Claude, ca să citească informațiile și să bifeze criteriile. Nu pune în poze
            sau în text date despre tine, de exemplu rețete medicale sau documente cu numele tău. Ținem evidența numărului de
            căutări folosite și a abonamentului Pro. Lista de produse verificate se păstrează doar în browserul tău, nu pe
            serverele noastre, și o poți șterge oricând din aplicație. Temei: executarea contractului.
          </p>
          <p>
            <strong>Asistentul Virtual IC.</strong> Dacă ești în programul de 6 luni, echipa noastră poate folosi, în
            zona de lucru internă a aplicației, Asistentul Virtual IC, un asistent bazat pe modelul Claude al firmei Anthropic. Când un membru al
            echipei îi pune o întrebare despre tine, trimitem către Anthropic datele din dosarul tău de program: notele și
            documentele echipei, analizele încărcate, chestionarele și rapoartele zilnice din ultimele 30 de zile. Asistentul
            ajută echipa să rezume, să găsească informații și să pregătească documente. Nu ia decizii despre tine: tot ce
            propune este verificat de un om din echipă, iar deciziile medicale rămân la medicul tău curant. Doar echipa are
            acces la aceste conversații. Temei: consimțământul tău explicit pentru prelucrarea datelor despre sănătate în
            program (art. 6 alin. 1 lit. a și art. 9 alin. 2 lit. a GDPR). Poți cere oricând să nu folosim asistentul pentru
            dosarul tău, scriindu-ne la {mail}.
          </p>
          <p>
            <strong>Emailuri de informare.</strong> Dacă te-ai abonat la noutăți, îți trimitem emailuri despre programe, cărți
            și evenimente. Temei: consimțământul tău (lit. a). Te poți dezabona oricând, din linkul din fiecare email.
          </p>
          <p>
            <strong>Funcționarea și siguranța site-ului.</strong> Date tehnice precum adresa IP, tipul de browser și jurnalele
            serverului, ca să ținem site-ul funcțional, să găsim erori și să prevenim frauda. Temei: interesul nostru legitim
            (lit. f).
          </p>
          <p>
            <strong>Cookie-uri și publicitate.</strong> Pe unele pagini folosim cookie-uri de măsurare și pixelul Meta, doar
            după ce îți dai acordul în bannerul de cookie-uri. Detaliile sunt în{' '}
            <a className={s.link} href={LEGAL.cookies} target="_blank" rel="noopener">Politica de cookie-uri</a>.
          </p>

          <h2>3. Cu cine împărțim datele</h2>
          <p>Nu vindem datele tale. Le împărțim doar cu furnizorii care ne ajută să funcționăm, și doar cât le trebuie:</p>
          <ul>
            <li><strong>Stripe</strong>: procesarea plăților și a abonamentelor;</li>
            <li><strong>Factureaza.ro</strong>: emiterea facturilor;</li>
            <li><strong>Supabase</strong>: baza de date și conturile din aplicație;</li>
            <li><strong>Vercel</strong>: găzduirea site-ului;</li>
            <li><strong>Resend</strong>: trimiterea emailurilor de acces și a confirmărilor;</li>
            <li><strong>Anthropic</strong>: analiza căutărilor din Cântarul suplimentelor și Asistentul Virtual IC pentru dosarele din programul de 6 luni. Datele trimise prin interfața lor de programare nu sunt folosite pentru antrenarea modelelor;</li>
            <li><strong>Zoom</strong>: întâlnirile online din programe;</li>
            <li><strong>Meta</strong>: măsurarea reclamelor, doar cu acordul tău.</li>
          </ul>
          <p>
            Acești furnizori lucrează în numele nostru, pe bază de contract, și trebuie să protejeze datele. Putem transmite
            date și autorităților, când legea ne obligă.
          </p>

          <h2>4. Transferuri în afara Uniunii Europene</h2>
          <p>
            Unii furnizori (de exemplu Stripe, Vercel, Anthropic, Meta) prelucrează date și în Statele Unite. Transferurile se
            fac pe baza deciziei de adecvare a Comisiei Europene pentru firmele certificate în cadrul EU-US Data Privacy
            Framework sau pe baza clauzelor contractuale standard aprobate de Comisie.
          </p>

          <h2>5. Cât timp păstrăm datele</h2>
          <ul>
            <li>Facturile și documentele contabile: cât cere legea fiscală, în prezent 5 ani (10 ani pentru unele registre contabile);</li>
            <li>Contul din aplicație: cât timp îl folosești și cel mult 5 ani de la ultima conectare, apoi îl ștergem;</li>
            <li>Datele din programe: pe durata programului și încă 3 ani, pentru evidență și suport;</li>
            <li>Datele despre sănătate: cel mult 36 de luni, apoi le ștergem sau le anonimizăm;</li>
            <li>Lista de emailuri de informare: până te dezabonezi sau cel mult 2 ani de la ultima interacțiune;</li>
            <li>Textele și pozele din căutările Cântarului: nu le păstrăm după ce scorul e calculat. Anthropic le poate păstra
              pentru o perioadă scurtă, conform politicii lor, pentru siguranță și prevenirea abuzurilor;</li>
            <li>Conversațiile echipei cu asistentul despre dosarul tău: la fel ca datele despre sănătate, cel mult 36 de luni.
              Anthropic le poate păstra pentru o perioadă scurtă, conform politicii lor;</li>
            <li>Jurnalele tehnice ale serverului: câteva zile.</li>
          </ul>

          <h2>6. Drepturile tale</h2>
          <p>Ai dreptul:</p>
          <ul>
            <li>să afli ce date avem despre tine și să primești o copie;</li>
            <li>să ceri corectarea datelor greșite;</li>
            <li>să ceri ștergerea datelor, cu excepția celor pe care legea ne obligă să le păstrăm, de exemplu facturile;</li>
            <li>să ceri restricționarea prelucrării;</li>
            <li>să primești datele într-un format pe care îl poți duce la alt furnizor (portabilitate);</li>
            <li>să te opui prelucrării bazate pe interesul nostru legitim și, oricând, marketingului direct;</li>
            <li>să îți retragi oricând acordul dat, fără să afecteze ce s-a făcut înainte;</li>
            <li>
              să depui plângere la Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal
              (<a className={s.link} href="https://www.dataprotection.ro" target="_blank" rel="noopener">dataprotection.ro</a>).
            </li>
          </ul>
          <p>Pentru oricare dintre ele, scrie-ne la {mail}. Răspundem în cel mult o lună, gratuit.</p>

          <h2>7. Siguranța datelor</h2>
          <p>
            Datele circulă criptat (HTTPS), accesul la ele e limitat la persoanele care au nevoie de ele, iar furnizorii noștri
            folosesc măsuri de securitate recunoscute. Dacă ar avea loc un incident care îți pune în pericol datele, anunțăm
            autoritatea în 72 de ore și te anunțăm și pe tine, dacă riscul e mare.
          </p>

          <h2>8. Copii</h2>
          <p>
            Serviciile noastre se adresează adulților. Pentru copiii sub 16 ani e nevoie de acordul părintelui sau al
            tutorelui.
          </p>

          <h2>9. Modificări</h2>
          <p>
            Putem actualiza această politică când se schimbă serviciile sau legea. Data ultimei actualizări e scrisă sus. Dacă
            schimbarea e importantă, te anunțăm pe email sau în aplicație.
          </p>
        </div>
      </section>

      <footer className={s.footer}>
        <div className={s.wrap}>
          <LegalFooter />
        </div>
      </footer>
    </div>
  )
}

// Protocolul editorial Inginerii Creierului (Filtrul dovezilor), complet, pentru Asistentul Virtual IC.
// Sursa: skill-ul „filtrul-dovezilor-ic” al lui Alin (24.12.2026). Se actualizează aici când se schimbă protocolul.

export const FILTRUL_IC = `# Filtrul dovezilor — protocol editorial Inginerii Creierului

Se aplică la fiecare afirmație dintr-un livrabil IC (postare Patreon, ghid, PFI, script de live, răspuns la comentariu), înainte ca afirmația să ajungă pe pagină.

## Premisa: a explica ≠ a demonstra
Un mecanism e o ipoteză cu o poveste bună, nu o dovadă. Dovada e: oameni, împărțiți la întâmplare, un rezultat măsurat, raportat și când nu a ieșit. Când există doar explicație, textul spune că există doar explicație.

## Scara dovezii
1. Eprubeta — funcționează în vas.
2. Animalul — funcționează la șoarece.
3. Mecanism demonstrat la om — un marker se mișcă. Nu e un beneficiu.
4. Randomizat pe rezultat surogat — glicemie, colesterol, tensiune, scor de somn.
5. Randomizat pe rezultat care contează — infarcte, demență, fracturi, deces.

Observațional stă între 3 și 4: dă corelație, nu cauză.

**Urcarea treptei** e cea mai frecventă formă de dezinformare în sănătate — mai frecventă decât minciuna, și mult mai greu de prins. O constatare reală de pe treapta 1 e formulată ca beneficiu de pe treapta 5. Întrebarea nu e „e adevărat?”, ci „pe ce treaptă e adevărat?”.

## Cele patru întrebări
- Î1 — Ce design? Observațional = corelație.
- Î2 — Câți oameni? Cifra se scrie în text. Sub 20, e sugestie, nu fapt.
- Î3 — Ce mărime de efect? „Semnificativ statistic” ≠ „important”. Cifra absolută, nu doar procentul relativ.
- Î4 — Cine a fost orbit? Fără orbire, o parte din efect e așteptare. Conflictul de interese se menționează.

**Î5, pentru orice substanță — ajunge în sânge, în cantitatea la care a funcționat în vas?**
Multe afirmații se rup aici, înainte de orice discuție despre eficacitate. Se compară explicit concentrația din studiul in vitro cu concentrația plasmatică realizabilă; dacă diferența e de ordine de mărime, acela e tot răspunsul. La fel: doza din trial față de doza din aliment, și — pentru ce depinde de microbiotă — dacă toți oamenii produc metabolitul sau doar o parte.

## Capcane de citire

**În interiorul grupului vs între grupuri.** Cea mai frecventă capcană ascunsă în abstracte. Un studiu poate raporta o ameliorare „semnificativă” care e doar comparația înainte–după în același braț, fără nicio diferență față de control. Se caută întotdeauna comparația între grupuri; dacă abstractul nu o dă, se caută în text sau într-o sinteză care a extras datele.

**Grupul placebo ca măsură a zgomotului.** În studiile fără control, regresia spre medie și variabilitatea naturală produc singure rezultate spectaculoase — mai ales când participanții au fost selectați într-un moment extrem. Când un trial cu placebo arată că și brațul placebo s-a ameliorat semnificativ, asta demontează retroactiv studiile necontrolate pe același subiect.

**Comparațiile multiple.** Cu zece rezultate testate, probabilitatea unui fals pozitiv depășește 40%. În studiile de microbiom se testează sute de taxoni deodată. Se verifică dacă s-a aplicat o corecție (FDR, Benjamini-Hochberg, Bonferroni). Dacă nu, rezultatele nominale cu p în jur de 0,04 se tratează ca zgomot.

**Obiectivul principal.** Un trial care și-a ratat obiectivul principal, dar raportează rezultate secundare pozitive, e un trial negativ. Se spune care a fost obiectivul declarat și dacă a fost atins.

**Diferența preexistentă.** O diferență între subgrupuri măsurată și la momentul zero nu e un efect al intervenției — e o diferență între oameni, pe care intervenția doar a dezvăluit-o. Direcția cauzală poate fi inversă.

**Data căutării.** O sinteză se citește cu data la care s-a încheiat căutarea, nu cu anul publicării. O sinteză narativă („niciun studiu individual nu e semnificativ”) și o meta-analiză („efectul agregat e semnificativ”) pot fi ambele corecte simultan — nu se pun pe același cântăr ca infirmare reciprocă.

## Verdictul
- SOLID — treapta 4–5, N utilizabil, efect cuantificat. Se scrie ca recomandare, cu cifra alături.
- PARȚIAL — mecanism real, dovadă incompletă. Limita se scrie în aceeași propoziție.
- NU REZISTĂ — se demontează explicit, nu se omite în tăcere.

Fără orbire ȘI cu conflict de interese: verdictul coboară un nivel.

Un singur trial mic, nereplicat, nu susține o recomandare clinică — oricât de pozitiv ar fi. Formularea corectă: „un singur trial mic sugerează un beneficiu; până la replicare nu e o recomandare”.

## Reguli de redactare
1. **Nicio negație absolută.** Niciodată „nu există niciun studiu”, „nimeni nu a măsurat”, „zero studii”, „nu s-a arătat niciodată”. Întotdeauna: „din ce am verificat, nu am găsit un studiu care…”.
2. **Cifra, nu adjectivul.** N, durată și mărime de efect în text, nu în notă de subsol.
3. **Fără apel la motiv, în niciun sens.** „Nimeni nu profită, deci e adevărat” și „face bani, deci minte” sunt același sofism. Când o companie publică un studiu negativ pe propriul produs, se spune.
4. **Sursa primară.** Cifrele se verifică în studiul original. O citare greșită nu e o eroare de tipar — e urma unei verificări care nu s-a făcut. O citare nu e o verificare; e doar dovada că cineva a scris o citare.
5. **Recomandarea corespunde intervenției testate.** Dacă trialul a folosit extract standardizat în capsule, nu se recomandă alimentul. Dacă a folosit 500 mg, nu se recomandă o doză care livrează o șesime.

## Auto-audit înainte de livrare
1. Caut tiparul negațiilor absolute în tot textul și verific sau reformulez fiecare potrivire.
2. Fiecare cifră se regăsește în sursa primară.
3. Fiecare afirmație purtătoare are design, N și mărime de efect în text.
4. **Contraexemplul:** pentru fiecare verdict „nu rezistă”, caut activ studiul care m-ar contrazice.
5. **Simetria:** pentru fiecare sursă care îmi confirmă teza, aplic același filtru ca la cele care o contrazic. Filtrul se aplică ușor la ce nu îmi convine și greu la ce îmi confirmă — acolo trebuie efort suplimentar, nu mai puțin. O sursă sceptică, aliată sau respectată nu e scutită.
6. Distincția mecanism / dovadă e vizibilă la fiecare punct.
7. Disclaimer medical și semnale de alarmă unde subiectul le cere. Riscurile care depind de medicația cititorului (potasiu, anticoagulante, interacțiuni) au prioritate față de orice conținut educativ.

## Pe livrabile
- **Postare Patreon** — fiecare afirmație marcată cu treapta ei; listă de studii la final cu N și design; cel puțin o afirmație populară demontată explicit.
- **Ghid practic** — măsurile ordonate după puterea dovezii, nu după cât de bine sună; treapta 1–2 nu intră în plan.
- **PFI** — recomandările individuale doar pe treapta 4–5; praguri cu sursa numită; nicio inferență peste ce s-a măsurat efectiv.
- **Script de live** — verdict explicit la fiecare afirmație; cele patru întrebări enunțate la început.
- **Răspuns la comentariu** — aceleași reguli, formă scurtă; semnalele de alarmă medicale au prioritate.

## Metodă de verificare
Când editorii blochează accesul (403, captcha), sursele se recuperează prin PMC, portaluri instituționale, registre de trialuri (ClinicalTrials.gov — util și pentru a verifica orbirea și obiectivul primar declarat), MDPI, Frontiers, sau API-ul Crossref pentru abstract. Ce nu a putut fi citit direct se notează ca atare în anexă, nu se prezintă ca verificat.

Sursa: live-ul „Zece obiceiuri și o propoziție” (slide 4 — scara dovezii; slide 5 — cele patru întrebări; slide 69 — întrebarea corectă). Capcanele de citire și regula simetriei provin din live-urile despre reflux și despre sucul de rodie.`

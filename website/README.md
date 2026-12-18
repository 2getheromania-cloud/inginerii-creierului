# Pagina de teste, de pe celălalt site

`ingineriicreierului.ro/teste.html` nu face parte din aplicația asta. E un
singur fișier HTML, de vreo 33 KB, pus direct în rădăcina site-ului (WordPress,
dar pagina e servită static, pe lângă el) și urcat de mână când se schimbă ceva.

Pagina ține cele cinci teste, calculează scorurile în browser și, la apăsarea
butonului „Trimite rezultatul echipei", trimite rezultatul aici:

    POST /api/teste

Ruta scrie un card în lista „Rezultate prospecți (înainte de 1:1)" și
înștiințează echipa pe email. Vezi `app/api/teste/route.ts`.

Codul care trimite stă **în teste.html**, nu în depozitul ăsta: dacă ar fi ținut
în două locuri, cele două s-ar depărta una de alta fără să observe nimeni. Ce
trebuie știut despre el:

- citește câmpurile `fName`, `fEmail`, `fDate`, `fMoment` și textul întreg al
  rezumatului din funcția `summaryText()`, pe care pagina o avea deja;
- dacă trimiterea pică, deschide clientul de email al participantului către
  microbiom@, cum făcea pagina înainte — nimeni nu rămâne fără nicio cale;
- dacă se schimbă adresa rutei sau ce așteaptă ea, se schimbă și în pagină,
  altfel completările încep să cadă pe varianta cu emailul fără ca cineva să
  afle.

Înainte: butonul doar deschidea clientul de email cu mesajul pregătit. Ajungea
deci doar când omul apăsa „trimite" și avea un client de email configurat pe
telefon; altfel rezultatul nu pleca nicăieri și nu rămânea nicio urmă.

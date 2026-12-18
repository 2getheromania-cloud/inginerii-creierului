/* Trimiterea rezultatelor de la cele 5 teste.
 *
 * Fișierul ăsta NU stă în aplicație: se urcă pe ingineriicreierului.ro, lângă
 * teste.html, iar pagina îl încarcă la final cu o singură linie:
 *
 *     <script src="teste-trimite.js"></script>
 *
 * E ținut aici ca să se știe de unde vine și să se poată modifica mai târziu.
 *
 * Ce face: butonul trimitea rezultatul deschizând clientul de email al
 * participantului, deci ajungea doar dacă omul apăsa „trimite" și avea un
 * client de email configurat. Acum rezultatul pleacă direct către aplicație,
 * care îl pune în tablă și înștiințează echipa. Dacă trimiterea nu merge,
 * se deschide tot emailul, ca înainte — nimeni nu rămâne fără nicio cale.
 */
(function () {
  var API = 'https://app.ingineriicreierului.ro/api/teste';
  var buton = document.getElementById('mailBtn');
  var nota = document.getElementById('copyNote');
  if (!buton || typeof window.summaryText !== 'function') return;

  buton.textContent = 'Trimite rezultatul echipei';

  function valoare(id) {
    var camp = document.getElementById(id);
    return camp ? camp.value.trim() : '';
  }
  function spune(text) {
    if (nota) nota.textContent = text;
    else alert(text);
  }

  buton.onclick = function () {
    var nume = valoare('fName');
    if (!nume) {
      spune('Scrieți întâi numele, sus de tot, ca să știm al cui e rezultatul.');
      var camp = document.getElementById('fName');
      if (camp) { camp.focus(); camp.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      return;
    }

    var rezumat = window.summaryText();
    var textVechi = buton.textContent;
    buton.disabled = true;
    buton.textContent = 'Se trimite…';
    spune('');

    fetch(API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        nume: nume,
        email: valoare('fEmail'),
        data: valoare('fDate'),
        moment: valoare('fMoment'),
        rezumat: rezumat,
      }),
    }).then(function (raspuns) {
      if (!raspuns.ok) throw new Error('raspuns ' + raspuns.status);
      buton.textContent = 'Trimis ✓';
      spune('Gata, rezultatul a ajuns la echipă. Vă căutăm noi pentru discuția 1:1.');
    }).catch(function () {
      buton.disabled = false;
      buton.textContent = textVechi;
      spune('Nu s-a putut trimite automat. Se deschide emailul, ca să-l trimiteți de acolo.');
      var subiect = 'Rezultate teste — ' + nume;
      location.href = 'mailto:microbiom@ingineriicreierului.ro'
        + '?subject=' + encodeURIComponent(subiect)
        + '&body=' + encodeURIComponent(rezumat);
    });
  };
})();

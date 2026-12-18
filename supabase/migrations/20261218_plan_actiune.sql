-- ════════════════════════════════════════════════════════════════════
--  Planul de acțiune în aplicație — 18 decembrie 2026
--
--  Planul de acțiune al programului era un document în Drive, cu o listă
--  de bifat și zeci de linkuri. Intră acum în aceeași listă cu traseul:
--  echipa bifează pașii, clientul îi vede în tabul Curs, așezați pe
--  săptămâna lor.
--
--  Două puncte din plan au fost rescrise, pentru că documentul trimitea
--  unde nu mai lucrăm: întrebările pe WhatsApp și raportarea în Google
--  Sheets. În aplicație scrie Mesaje, Comunitate și jurnalul zilnic.
-- ════════════════════════════════════════════════════════════════════

alter table public.traseu_pasi
  add column if not exists vizibil_cursant boolean not null default false,
  add column if not exists linkuri jsonb not null default '[]'::jsonb;

comment on column public.traseu_pasi.vizibil_cursant is
  'Pasul apare în planul de acțiune din tabul Curs. Cei operaționali (PFI, ședința de vânzare) rămân doar pentru echipă.';
comment on column public.traseu_pasi.linkuri is
  'Linkurile pasului: [{"text": "...", "url": "..."}]';

-- Pașii de până acum rămân interni, în afara celor care au sens și pentru client.
update public.traseu_pasi set vizibil_cursant = true
 where cod in ('teste', 'analize-start', 'sedinta-comuna', 'calendar-psihologie', 'analize-control');

select 'coloane ok' as rezultat;

-- ───────────── pașii din planul de acțiune ─────────────
insert into public.traseu_pasi
  (cod, nume, descriere, zi_offset, pozitie, vizibil_cursant, linkuri, responsabil_id)
values
  ('plan-acces-detox', 'Acces la protocolul de start, Detox 21', 'La finalul protocolului evaluăm rapoartele și vedem dacă repetăm sau trecem mai departe.', 1, 150, true,
   '[{"text": "Protocolul Detox 21", "url": "https://drive.google.com/drive/folders/1KXKUckDsC7E-x2W52ENiTJ6jHFCy1rPq"}]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('plan-acces-materiale', 'Acces la materialele de microbiom', 'Materialele de suport, rețetele, suplimentele și înregistrările de mentorare. Pentru parcurs e nevoie de laptop sau tabletă, nu de telefon.', 1, 160, true,
   '[{"text": "Materiale de suport", "url": "https://drive.google.com/drive/folders/1lXGP6buOq2pGPsu3Kv1Now1VA2SN1JTs"}, {"text": "Rețete", "url": "https://drive.google.com/drive/folders/10kE_6NTKmktFC2SfRP7NFXPqmqti9-gs"}, {"text": "Suplimente microbiom", "url": "https://docs.google.com/document/d/1xD9oMmTr_OD8NotMj_aM0A5yQKiX9ty_MNzwMtA1RhQ/edit"}, {"text": "Suplimente tiroidă", "url": "https://docs.google.com/document/d/1abH79JfZmD45VVwluyygJzb3gL9UOaHRO6hDCXUylIw/edit"}, {"text": "Înregistrări de mentorare", "url": "https://drive.google.com/drive/folders/1ZoA5fULuH0tMcSousbFC0aBxI0jr413R"}]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('plan-intrebari-in-app', 'Întrebările se pun în aplicație', 'La Mesaje, pentru discuția cu echipa, și la Comunitate, pentru ce folosește tuturor. Acolo răspundem și acolo rămâne scris.', 1, 170, true,
   '[]'::jsonb,
   (select id from public.profiles where email = 'lenuta.vina@gmail.com')),
  ('plan-jurnal-zilnic', 'Jurnalul zilnic pornit în aplicație', 'Raportarea se face în aplicație, zilnic. Echipa de nutriție vede rapoartele fără să mai trimiteți nimic.', 1, 180, true,
   '[]'::jsonb,
   (select id from public.profiles where email = 'lenuta.vina@gmail.com')),
  ('plan-comanda-suplimente', 'Suplimentele comandate', 'Acum, sau după ce vin analizele. Pentru Detox 21 comandați ce a spus echipa de nutriție; cele de microbiom sunt în lista de mai jos.', 3, 190, true,
   '[{"text": "Suplimente microbiom", "url": "https://docs.google.com/document/d/1xD9oMmTr_OD8NotMj_aM0A5yQKiX9ty_MNzwMtA1RhQ/edit"}]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('plan-ficat-circadian', 'Protocolul de ficat și resetarea ritmului circadian', 'Primele 30 de zile, în paralel cu Detox 21 — nu în locul lui. Protocolul de ficat e obligatoriu peste 25 de puncte la testul de ficat.', 2, 200, true,
   '[{"text": "Protocolul complet de ficat", "url": "https://docs.google.com/document/d/1D-Ia8YkLRsK87ELYuhwZRAdQAleVfSrbi8O7dZKd-X8/edit"}, {"text": "Resetarea ritmului circadian", "url": "https://docs.google.com/document/d/1VY4G0CVP03f9nRe0vrzVWPmWcMrk0waUkua5fxSQIWs/edit"}, {"text": "Calm în 60 de secunde — nervul vag", "url": "https://ingineriicreierului.ro/wp-content/uploads/2025/11/Calm-in-60-de-secunde-%E2%80%93-Respiratia-care-reeduca-sistemul-nervos-.pdf"}]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('plan-rezistenta-insulina', 'Ghidul de rezistență la insulină, unde e cazul', 'Se parcurge de la bun început și se respectă cât mai mult. Include și programul de exerciții.', 2, 210, true,
   '[{"text": "Stabilizarea glicemiei", "url": "https://ingineriicreierului.ro/wp-content/uploads/2025/07/Stabilizarea-Glicemiei-si-Inversarea-Rezistentei-la-Insulina-.pdf"}, {"text": "Material explicativ", "url": "https://drive.google.com/file/d/1OviXXe2eYsdCIw7XQKzk6U1pIKT58FVC/view"}, {"text": "Program de forță, 3 zile pe săptămână", "url": "https://ingineriicreierului.ro/wp-content/uploads/2025/07/PROGRAM-SAPTAMANAL-%E2%80%93-3-zilesaptamana-full-body.pdf"}]'::jsonb,
   (select id from public.profiles where email = 'epureioanacristina98@gmail.com')),
  ('plan-sibo-candida', 'Protocolul SIBO sau Anti-Candidoză, dacă situația o cere', 'Primele două sau patru săptămâni, înaintea rețetelor de microbiom. Personalizarea se discută separat cu echipa.', 2, 220, true,
   '[{"text": "Protocol SIBO", "url": "https://drive.google.com/drive/folders/1kJC-6o_n2i8Yz5En84kwUwprtU3OMs7f"}, {"text": "Protocol Anti-Candidoză", "url": "https://drive.google.com/drive/folders/1xGFTaanl5eAjND61UtS_fAwrS4MHT_5I"}]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('plan-polifenoli-supe', 'Polifenolii la fermentat și bazele de supă la congelator', 'În săptămâna de tranziție dintre Detox și microbiom. Meniurile pot fi din oricare dintre cele două.', 22, 1050, true,
   '[{"text": "Polifenoli fermentați", "url": "https://drive.google.com/file/d/1NBAxZ_Nw3d5zhj-WmDC83-8aN5fLV-kk/view"}, {"text": "Supă vegetală", "url": "https://docs.google.com/document/d/1mQNSGXwcZDHBYDZlLrNlnCZ3m7QGyIT8-SQcnRhvr4E/edit"}, {"text": "Supă de pui", "url": "https://docs.google.com/document/d/1aVLEs4FyL6ZxpZQAtkndb3aUoBNMfc-TCkCKaeebkKY/edit"}, {"text": "Supă de vită", "url": "https://docs.google.com/document/d/1MaiOaPrAsXay7wqlvG8MpHZH4BFFLMU3Dn6mgiifQPY/edit"}]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('plan-forta-miokine', 'Planul de exerciții de forță pornit', 'Cu prioritate, odată cu Faza 1, pentru activarea miokinelor.', 29, 1250, true,
   '[{"text": "Program de forță, 3 zile pe săptămână", "url": "https://ingineriicreierului.ro/wp-content/uploads/2025/07/PROGRAM-SAPTAMANAL-%E2%80%93-3-zilesaptamana-full-body.pdf"}]'::jsonb,
   (select id from public.profiles where email = 'epuredaniel998@gmail.com')),
  ('plan-aderenta-faza1', 'Aderență 100% în Faza 1', 'Trei săptămâni, trei ședințe de grup cu mentorul. Până la finalul fazei scade inflamația și revine energia, dacă protocolul se ține întocmai.', 29, 1260, true,
   '[]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('plan-aderenta-faza2', 'Aderență minim 90% în Faza 2', 'Patru săptămâni de boost metabolic. Zece la sută se poate consuma și din afara listei.', 50, 1270, true,
   '[]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('plan-analize-tiroida', 'Analizele pentru tiroidă', 'Înainte de Faza 3, ca să intrăm în programul de 30 de zile cu cifrele pe masă.', 71, 1280, true,
   '[{"text": "Analizele recomandate pentru tiroidă", "url": "https://docs.google.com/document/d/1dogqpxAui6XhwT5bOazwun4p3vG2ILOv27wBo6I7N-0/edit"}]'::jsonb,
   (select id from public.profiles where email = 'epureioanacristina98@gmail.com')),
  ('plan-evaluare-16', 'Evaluarea din săptămâna 16', 'Dacă totul e bine, continuăm cu cele 8 săptămâni de monitorizare. Dacă nu, reluăm microbiomul, faza 1 sau faza 2.', 106, 1450, true,
   '[]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('plan-post-intermitent', 'Postul intermitent, în monitorizare', 'Săptămânile 17–24, după o evaluare bună.', 113, 1460, true,
   '[{"text": "Protocolul de post intermitent", "url": "https://drive.google.com/drive/folders/1VPBPtgZz33Shuy3uHLSKnHWQmT9-kuM_"}]'::jsonb,
   (select id from public.profiles where email = 'sarahelizamihaila@gmail.com'))
on conflict (cod) do nothing;

select 'plan ok' as rezultat,
       (select count(*) from public.traseu_pasi) as pasi_total,
       (select count(*) from public.traseu_pasi where vizibil_cursant) as vizibili_cursantului;

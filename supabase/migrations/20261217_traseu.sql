-- ════════════════════════════════════════════════════════════════════
--  Traseul clientului — 17 decembrie 2026
--
--  Punctul 7 din lista de după ședința de echipă: tot parcursul scris în
--  aplicație, ca sistemul să anunțe responsabilul la fiecare pas și
--  echipa să vadă unde e fiecare om.
--
--  Cum funcționează: fiecare pas are o zi față de data de start a
--  cursantului (app_start_date). Calendarul propune — la ziua lui, pasul
--  devine scadent — iar bifa cuiva din echipă îl închide. Un pas scadent
--  și nebifat apare ca întârziat.
--
--  Lista de pași se editează din /admin/traseu, nu din cod.
-- ════════════════════════════════════════════════════════════════════

-- ───────────── definiția pașilor ─────────────
create table if not exists public.traseu_pasi (
  id              uuid primary key default gen_random_uuid(),
  cod             text not null unique,
  nume            text not null,
  descriere       text not null default '',
  -- zile față de app_start_date; negativ = înainte de start
  zi_offset       integer not null default 0,
  -- cine primește anunțul când pasul devine scadent
  responsabil_id  uuid references public.profiles(id) on delete set null,
  pozitie         double precision not null default 0,
  activ           boolean not null default true,
  created_at      timestamptz not null default now()
);
create index if not exists traseu_pasi_ordine_idx
  on public.traseu_pasi(activ, pozitie);

-- ───────────── starea pe cursant ─────────────
create table if not exists public.traseu_stari (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  pas_id     uuid not null references public.traseu_pasi(id) on delete cascade,
  -- 'facut'   = bifat de cineva din echipă
  -- 'sarit'   = nu se aplică acestui om
  -- 'anuntat' = nebifat; rândul ține doar minte că a plecat anunțul
  stare      text not null default 'facut',
  nota       text not null default '',
  facut_de   uuid references public.profiles(id) on delete set null,
  facut_la   timestamptz not null default now(),
  -- când a plecat anunțul către responsabil, ca să nu plece de două ori
  anuntat_la timestamptz,
  unique (user_id, pas_id)
);
create index if not exists traseu_stari_user_idx on public.traseu_stari(user_id);

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'traseu_stari_stare_ck') then
    alter table public.traseu_stari
      add constraint traseu_stari_stare_ck check (stare in ('facut', 'sarit', 'anuntat'));
  end if;
end $$;

-- ───────────── RLS ─────────────
-- Pașii: oricine autentificat îi poate citi (cursantul își vede parcursul),
-- dar îi schimbă doar adminii. Stările sunt doar pentru echipă: conțin cine
-- și când a făcut ce, pentru fiecare om.
alter table public.traseu_pasi enable row level security;
drop policy if exists traseu_pasi_citire on public.traseu_pasi;
create policy traseu_pasi_citire on public.traseu_pasi
  for select using (auth.uid() is not null);
drop policy if exists traseu_pasi_admin on public.traseu_pasi;
create policy traseu_pasi_admin on public.traseu_pasi
  for all using (public.is_admin()) with check (public.is_admin());

alter table public.traseu_stari enable row level security;
drop policy if exists traseu_stari_admin on public.traseu_stari;
create policy traseu_stari_admin on public.traseu_stari
  for all using (public.is_admin()) with check (public.is_admin());

-- ───────────── lista de pornire ─────────────
-- Draft, de corectat din /admin/traseu. Responsabilii se leagă după email;
-- dacă un email nu există încă, pasul rămâne fără responsabil.
insert into public.traseu_pasi (cod, nume, descriere, zi_offset, pozitie, responsabil_id)
values
  ('teste', 'Cele cinci teste completate',
   'Testele de simptome, trimise la programare. Fără ele nu există baseline.',
   -14, 100, (select id from public.profiles where email = 'lenuta.vina@gmail.com')),
  ('sedinta-vanzare', 'Ședința 1:1 ținută',
   'O ține administratorul. Dacă nu s-a ținut, restul traseului nu pornește.',
   -10, 200, (select id from public.profiles where email = '2getheromania@gmail.com')),
  ('analize-start', 'Analizele de start cerute și primite',
   'Lista de analize trimisă, rezultatele încărcate în fișă.',
   -7, 300, (select id from public.profiles where email = 'epureioanacristina98@gmail.com')),
  ('pfi-initial', 'PFI-ul inițial în aplicație',
   'Încărcat ca document de tip PFI, ca să aibă un singur link de acum înainte.',
   -2, 400, (select id from public.profiles where email = '2getheromania@gmail.com')),
  ('sedinta-comuna', 'Prima ședință comună cu echipa și Narcisa',
   'Toate departamentele se întâlnesc o dată cu clientul, la început.',
   1, 500, (select id from public.profiles where email = 'narcipostbox@gmail.com')),
  ('calendar-psihologie', 'Calendarul ședințelor de psihologie stabilit',
   'Cele 12 ședințe de grup și cele 4 individuale, în primele trei luni.',
   2, 600, (select id from public.profiles where email = 'narcipostbox@gmail.com')),
  ('obiceiuri-pornite', 'Bifarea obiceiurilor pornită',
   'Cele 7 zilnice, 6 săptămânale și 3 lunare, din prima zi.',
   1, 700, (select id from public.profiles where email = 'lenuta.vina@gmail.com')),
  ('detox-start', 'Detox 21 pornit',
   'Meniuri, suplimente și jurnalul zilnic în aplicație.',
   1, 800, (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('primul-raport', 'Primul raport în formatul nou',
   'Ziua, săptămâna, numele exact al rețetei și observațiile.',
   8, 900, (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('sedinta-luni', 'Intrat în ședința de luni',
   'Structura și exercițiile scrise, partea de fizioterapie și polivagal.',
   8, 1000, (select id from public.profiles where email = 'epuredaniel998@gmail.com')),
  ('detox-final', 'Detox 21 încheiat, teste refăcute',
   'Reintroducerea terminată, testele de simptome date a doua oară.',
   22, 1100, (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('microbiom-faza1', 'Faza 1 de microbiom pornită',
   'Trecerea din Detox în protocolul de refacere a microbiomului.',
   29, 1200, (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('analize-control', 'Analize de control la trei luni',
   'Ce se repetă din lista de start, plus ce a cerut medicul între timp.',
   90, 1300, (select id from public.profiles where email = 'epureioanacristina98@gmail.com')),
  ('faza-tiroida', 'Faza de tiroidă pornită',
   'Partea a doua a programului de 24 de săptămâni.',
   112, 1400, (select id from public.profiles where email = 'sarahelizamihaila@gmail.com')),
  ('final-program', 'Programul încheiat, evaluare finală',
   'Testele refăcute a treia oară, comparația cu baseline-ul, ce urmează.',
   168, 1500, (select id from public.profiles where email = '2getheromania@gmail.com'))
on conflict (cod) do nothing;

select 'traseu ok' as rezultat,
       (select count(*) from public.traseu_pasi) as pasi,
       (select count(*) from public.traseu_pasi where responsabil_id is null) as fara_responsabil;

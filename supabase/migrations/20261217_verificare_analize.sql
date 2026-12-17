-- ════════════════════════════════════════════════════════════════════
--  Stegulețul de verificare — 17 decembrie 2026
--
--  Din ședința de echipă: în primele luni, Sarah și Ioana nu duc
--  interpretarea analizelor direct la client. O marchează pe cardul din
--  tablă, administratorul o vede, răspunde, abia apoi merge mai departe.
--
--  Starea stă pe cardul din tablă, pentru că acolo stau deja analizele,
--  PFI-urile și rapoartele. RLS-ul tabelului rămâne cel din
--  20261216_tabla.sql — doar adminii.
-- ════════════════════════════════════════════════════════════════════

alter table public.tabla_cards
  add column if not exists review_state text not null default 'none',
  add column if not exists review_note text not null default '',
  add column if not exists review_requested_by uuid references public.profiles(id) on delete set null,
  add column if not exists review_requested_at timestamptz,
  add column if not exists review_reply text not null default '',
  add column if not exists reviewed_by uuid references public.profiles(id) on delete set null,
  add column if not exists reviewed_at timestamptz;

-- 'none'    — cardul nu cere verificare
-- 'pending' — cineva a cerut verificarea și așteaptă răspuns
-- 'done'    — administratorul a răspuns
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'tabla_cards_review_state_ck'
  ) then
    alter table public.tabla_cards
      add constraint tabla_cards_review_state_ck
      check (review_state in ('none', 'pending', 'done'));
  end if;
end $$;

-- Lista celor în așteptare se citește des și e mică: index parțial.
create index if not exists tabla_cards_review_pending_idx
  on public.tabla_cards(review_requested_at)
  where review_state = 'pending';

select 'verificare analize ok' as rezultat,
       (select count(*) from information_schema.columns
        where table_schema = 'public' and table_name = 'tabla_cards'
          and column_name like 'review%') as coloane_noi;

-- ════════════════════════════════════════════════════════════════════
--  Cursantul își vede bifele din planul lui — 18 decembrie 2026
--
--  traseu_stari e închis prin RLS la admini, pentru că ține cine și când
--  a făcut ce, plus notele interne. Cursantul are nevoie doar să știe
--  dacă pasul lui e bifat sau sărit.
--
--  Îi dăm atât, printr-o vedere care ocolește RLS-ul tabelului, dar își
--  filtrează singură rândurile după cine întreabă, și care nu expune
--  nota, cine a bifat și când.
-- ════════════════════════════════════════════════════════════════════

create or replace view public.traseu_stari_mele
with (security_invoker = off) as
  select user_id, pas_id, stare
  from public.traseu_stari
  where user_id = auth.uid();

revoke all on public.traseu_stari_mele from anon;
grant select on public.traseu_stari_mele to authenticated;

select 'vedere ok' as rezultat,
       (select count(*) from information_schema.views
        where table_schema = 'public' and table_name = 'traseu_stari_mele') as vederi;

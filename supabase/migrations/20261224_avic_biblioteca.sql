-- ════════════════════════════════════════════════════════════════════
--  Biblioteca Asistentului Virtual IC (24.12.2026)
--  Documentele IC (Drive-ul de program, cartea, lecțiile, deciziile de program),
--  tăiate în fragmente căutabile. Doar adminii și serverul au acces.
-- ════════════════════════════════════════════════════════════════════

create table if not exists public.avic_docs (
  id          uuid primary key default gen_random_uuid(),
  titlu       text not null,
  sursa       text not null,                 -- drive | carte | proiect | aplicatie
  categorie   text,                          -- ex. „Protocol microbiom”, „Rețete”, „Cele 7 Etape”
  drive_id    text unique,
  url         text,
  mime        text,
  stare       text not null default 'gata',  -- de_copiat | copiat | gata | sarit | eroare
  nota        text,
  caractere   int not null default 0,
  storage_path text,
  modificat   timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.avic_fragmente (
  id          bigserial primary key,
  doc_id      uuid not null references public.avic_docs(id) on delete cascade,
  ord         int not null,
  text        text not null,
  -- textul fără diacritice și cu litere mici, pentru căutare
  simplu      text not null,
  cauta       tsvector generated always as (to_tsvector('simple', simplu)) stored
);
create index if not exists avic_fragmente_cauta_idx on public.avic_fragmente using gin(cauta);
create index if not exists avic_fragmente_doc_idx on public.avic_fragmente(doc_id, ord);

-- Căutare: q vine deja normalizat ca expresie tsquery (ex. 'magnez:* | somn:*')
create or replace function public.avic_cauta(q text, n int default 8)
returns table (fragment_id bigint, doc_id uuid, ord int, titlu text, sursa text, categorie text, url text, text text, scor real)
language sql stable security definer set search_path = public as $$
  select f.id, f.doc_id, f.ord, d.titlu, d.sursa, d.categorie, d.url, f.text,
         ts_rank_cd(f.cauta, to_tsquery('simple', q)) as scor
  from avic_fragmente f join avic_docs d on d.id = f.doc_id
  where d.stare = 'gata' and f.cauta @@ to_tsquery('simple', q)
  order by scor desc
  limit greatest(1, least(n, 20));
$$;
revoke all on function public.avic_cauta(text, int) from public, anon, authenticated;
grant execute on function public.avic_cauta(text, int) to service_role;

alter table public.avic_docs enable row level security;
alter table public.avic_fragmente enable row level security;
drop policy if exists avic_docs_admin on public.avic_docs;
create policy avic_docs_admin on public.avic_docs for all using (public.is_admin()) with check (public.is_admin());
drop policy if exists avic_fragmente_admin on public.avic_fragmente;
create policy avic_fragmente_admin on public.avic_fragmente for all using (public.is_admin()) with check (public.is_admin());

-- fișierele copiate din Drive, înainte de extragerea textului
insert into storage.buckets (id, name, public) values ('avic', 'avic', false) on conflict (id) do nothing;
drop policy if exists avic_files_admin on storage.objects;
create policy avic_files_admin on storage.objects for all
  using (bucket_id = 'avic' and public.is_admin()) with check (bucket_id = 'avic' and public.is_admin());

select 'avic ok' as rezultat;

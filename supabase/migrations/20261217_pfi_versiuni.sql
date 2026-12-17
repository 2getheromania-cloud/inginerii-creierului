-- ════════════════════════════════════════════════════════════════════
--  PFI-ul ca document unic — 17 decembrie 2026
--
--  Observația Sarei din ședința de echipă: același PFI ajunge la cursant
--  de mai multe ori, ca fișiere diferite, și de fiecare dată trebuie
--  explicat care e versiunea bună.
--
--  Soluția: un singur rând de tip 'pfi' pe cursant. La actualizare,
--  fișierul vechi trece în document_versions, iar rândul rămâne același —
--  deci și linkul pe care îl are cursantul rămâne același. Versiunile
--  vechi se văd doar de echipă.
-- ════════════════════════════════════════════════════════════════════

alter table public.documents
  add column if not exists kind text not null default 'general',
  add column if not exists version integer not null default 1,
  add column if not exists updated_at timestamptz not null default now();

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'documents_kind_ck') then
    alter table public.documents
      add constraint documents_kind_ck check (kind in ('general', 'pfi'));
  end if;
end $$;

-- Un singur PFI pe cursant. Dacă există deja mai multe fișiere cu „PFI" în
-- nume, ele rămân 'general': indexul se aplică doar rândurilor marcate.
create unique index if not exists documents_pfi_unic
  on public.documents(user_id) where kind = 'pfi';

-- ───────────── versiunile înlocuite ─────────────
create table if not exists public.document_versions (
  id           uuid primary key default gen_random_uuid(),
  document_id  uuid not null references public.documents(id) on delete cascade,
  version      integer not null,
  name         text not null,
  file_path    text not null,
  size_bytes   bigint,
  replaced_at  timestamptz not null default now(),
  replaced_by  uuid references public.profiles(id) on delete set null
);
create index if not exists document_versions_doc_idx
  on public.document_versions(document_id, version desc);

alter table public.document_versions enable row level security;

-- Versiunile vechi sunt doar pentru echipă. Cursantul vede un singur PFI.
drop policy if exists document_versions_admin on public.document_versions;
create policy document_versions_admin on public.document_versions
  for all using (public.is_admin()) with check (public.is_admin());

select 'pfi versiuni ok' as rezultat,
       (select count(*) from public.documents where kind = 'pfi') as pfi_marcate;

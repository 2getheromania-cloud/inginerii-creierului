-- ════════════════════════════════════════════════════════════════════
--  Tabla — tablă de lucru de tip Trello, doar pentru admini
--  16 decembrie 2026.
--
--  Înlocuiește tabla Trello „Inginerii Creierului”: o listă pe cursant,
--  carduri pentru întâlniri, rapoarte, PFI-uri, analize.
--  Datele sunt de sănătate, deci totul e închis prin RLS la is_admin()
--  (funcția există deja în schema.sql), iar fișierele stau în bucket-ul
--  privat „tabla”, deschise doar prin link semnat.
-- ════════════════════════════════════════════════════════════════════

create table if not exists public.tabla_boards (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  position    double precision not null default 0,
  trello_id   text unique,
  created_at  timestamptz not null default now()
);

create table if not exists public.tabla_lists (
  id          uuid primary key default gen_random_uuid(),
  board_id    uuid not null references public.tabla_boards(id) on delete cascade,
  name        text not null,
  position    double precision not null default 0,
  profile_id  uuid references public.profiles(id) on delete set null,
  archived    boolean not null default false,
  trello_id   text unique,
  created_at  timestamptz not null default now()
);
create index if not exists tabla_lists_board_idx on public.tabla_lists(board_id, position);

create table if not exists public.tabla_labels (
  id        uuid primary key default gen_random_uuid(),
  board_id  uuid not null references public.tabla_boards(id) on delete cascade,
  name      text not null default '',
  color     text not null default 'gray'
);

create table if not exists public.tabla_cards (
  id           uuid primary key default gen_random_uuid(),
  list_id      uuid not null references public.tabla_lists(id) on delete cascade,
  title        text not null,
  description  text not null default '',
  position     double precision not null default 0,
  due          timestamptz,
  due_done     boolean not null default false,
  label_ids    uuid[] not null default '{}',
  assignee_id  uuid references public.profiles(id) on delete set null,
  archived     boolean not null default false,
  trello_id    text unique,
  trello_url   text,
  created_by   uuid references public.profiles(id) on delete set null,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists tabla_cards_list_idx on public.tabla_cards(list_id, position);

create table if not exists public.tabla_checklist_items (
  id        uuid primary key default gen_random_uuid(),
  card_id   uuid not null references public.tabla_cards(id) on delete cascade,
  text      text not null,
  done      boolean not null default false,
  position  double precision not null default 0
);
create index if not exists tabla_checklist_card_idx on public.tabla_checklist_items(card_id);

create table if not exists public.tabla_comments (
  id          uuid primary key default gen_random_uuid(),
  card_id     uuid not null references public.tabla_cards(id) on delete cascade,
  author_id   uuid references public.profiles(id) on delete set null,
  body        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists tabla_comments_card_idx on public.tabla_comments(card_id);

create table if not exists public.tabla_attachments (
  id            uuid primary key default gen_random_uuid(),
  card_id       uuid not null references public.tabla_cards(id) on delete cascade,
  name          text not null,
  url           text,            -- link extern (Drive, site, Trello)
  storage_path  text,            -- fișier în bucket-ul „tabla”
  mime          text,
  bytes         bigint,
  trello_id     text unique,
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);
create index if not exists tabla_attachments_card_idx on public.tabla_attachments(card_id);

-- updated_at la fiecare modificare de card
create or replace function public.tabla_touch() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists tabla_cards_touch on public.tabla_cards;
create trigger tabla_cards_touch before update on public.tabla_cards
  for each row execute function public.tabla_touch();

-- ───────────── RLS: doar adminii ─────────────
do $$
declare t text;
begin
  foreach t in array array['tabla_boards','tabla_lists','tabla_labels','tabla_cards',
                           'tabla_checklist_items','tabla_comments','tabla_attachments']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all using (public.is_admin()) with check (public.is_admin())',
                   t || '_admin', t);
  end loop;
end $$;

-- ───────────── fișierele: bucket privat ─────────────
insert into storage.buckets (id, name, public)
values ('tabla', 'tabla', false)
on conflict (id) do nothing;

drop policy if exists tabla_files_admin on storage.objects;
create policy tabla_files_admin on storage.objects
  for all using (bucket_id = 'tabla' and public.is_admin())
  with check (bucket_id = 'tabla' and public.is_admin());

-- ───────────── timp real ─────────────
do $$
declare t text;
begin
  foreach t in array array['tabla_lists','tabla_cards','tabla_checklist_items','tabla_comments','tabla_attachments']
  loop
    if not exists (select 1 from pg_publication_tables
                   where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select 'tabla ok' as rezultat,
       (select count(*) from pg_tables where schemaname = 'public' and tablename like 'tabla_%') as tabele;

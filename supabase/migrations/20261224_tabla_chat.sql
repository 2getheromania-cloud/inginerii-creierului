-- ════════════════════════════════════════════════════════════════════
--  Chatul de lucru cu Claude, pe fiecare client din Tabla (24.12.2026)
--  O conversație aparține unei liste (unui client) și e vizibilă întregii
--  echipe de admini. Datele sunt de sănătate: RLS la is_admin().
-- ════════════════════════════════════════════════════════════════════

create table if not exists public.tabla_chats (
  id          uuid primary key default gen_random_uuid(),
  list_id     uuid not null references public.tabla_lists(id) on delete cascade,
  title       text not null default 'Conversație nouă',
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists tabla_chats_list_idx on public.tabla_chats(list_id, updated_at desc);

create table if not exists public.tabla_chat_messages (
  id          uuid primary key default gen_random_uuid(),
  chat_id     uuid not null references public.tabla_chats(id) on delete cascade,
  role        text not null check (role in ('user','assistant')),
  content     text not null default '',
  author_id   uuid references public.profiles(id) on delete set null,
  propuneri   jsonb not null default '[]',
  surse       jsonb not null default '[]',
  created_at  timestamptz not null default now()
);
create index if not exists tabla_chat_messages_chat_idx on public.tabla_chat_messages(chat_id, created_at);

do $$
declare t text;
begin
  foreach t in array array['tabla_chats','tabla_chat_messages'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all using (public.is_admin()) with check (public.is_admin())', t || '_admin', t);
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

select 'chat ok' as rezultat, (select count(*) from pg_tables where schemaname='public' and tablename like 'tabla_chat%') as tabele;

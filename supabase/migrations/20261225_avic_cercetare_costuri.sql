-- Asistentul Virtual IC: pagina „Cercetare” (întrebări generale, fără un client anume)
-- și jurnalul de cost pentru tot ce nu e în chatul din Tabla (ciornele din Mesaje, Cercetare).

create table if not exists public.avic_cercetare_chats (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  title       text not null default 'Cercetare nouă',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists avic_cercetare_chats_user_idx on public.avic_cercetare_chats(user_id, updated_at desc);

create table if not exists public.avic_cercetare_mesaje (
  id          uuid primary key default gen_random_uuid(),
  chat_id     uuid not null references public.avic_cercetare_chats(id) on delete cascade,
  role        text not null check (role in ('user','assistant')),
  content     text not null default '',
  propuneri   jsonb not null default '[]',
  surse       jsonb not null default '[]',
  model       text,
  tokeni      jsonb,
  cost_usd    numeric(10,4),
  created_at  timestamptz not null default now()
);
create index if not exists avic_cercetare_mesaje_chat_idx on public.avic_cercetare_mesaje(chat_id, created_at);

create table if not exists public.avic_utilizare (
  id          bigserial primary key,
  user_id     uuid references public.profiles(id) on delete set null,
  tip         text not null,               -- 'mesaje' | 'cercetare'
  client_id   uuid references public.profiles(id) on delete set null,
  model       text,
  tokeni      jsonb,
  cost_usd    numeric(10,4) not null default 0,
  created_at  timestamptz not null default now()
);
create index if not exists avic_utilizare_data_idx on public.avic_utilizare(created_at desc);

do $$
declare t text;
begin
  foreach t in array array['avic_cercetare_chats','avic_cercetare_mesaje','avic_utilizare'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists %I on public.%I', t || '_admin', t);
    execute format('create policy %I on public.%I for all using (public.is_admin()) with check (public.is_admin())', t || '_admin', t);
  end loop;
end $$;

select 'cercetare ok' as rezultat;

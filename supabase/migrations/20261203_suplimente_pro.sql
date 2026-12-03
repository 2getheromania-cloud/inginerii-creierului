-- Cântarul suplimentelor: abonamentul Pro (19 lei/lună sau 149 lei/an, prin Stripe).
-- Separat de programe și de carte: nu folosește stripe_prices, enrollments sau stripe_events.

create table if not exists public.suplimente_abonamente (
  user_id                uuid primary key references auth.users(id) on delete cascade,
  email                  text not null,
  stripe_customer_id     text unique,
  stripe_subscription_id text unique,
  status                 text not null default 'incomplete', -- statusul din Stripe: trialing, active, past_due, canceled...
  plan                   text,                                -- lunar | anual
  pana_la                timestamptz,                         -- sfârșitul perioadei plătite sau al probei
  anulare_la_final       boolean not null default false,
  proba_folosita         boolean not null default false,
  actualizat             timestamptz not null default now()
);

alter table public.suplimente_abonamente enable row level security;

drop policy if exists "suplimente_abonamente: citește-l pe al tău" on public.suplimente_abonamente;
create policy "suplimente_abonamente: citește-l pe al tău"
  on public.suplimente_abonamente for select
  to authenticated
  using (auth.uid() = user_id);

-- Contoare pentru căutările automate (costul API-ului):
--   gratuit:<hash ip>:<lună>   3 pe lună pentru cine nu are Pro
--   gratuit-zi:<zi>            plafon zilnic pe tot site-ul pentru căutările gratuite
--   pro:<user_id>:<zi>         plafon zilnic pentru un abonat
-- IP-ul nu se păstrează: cheia conține doar o amprentă (hash) a lui.
create table if not exists public.suplimente_contor (
  cheie      text primary key,
  numar      int  not null default 0,
  actualizat timestamptz not null default now()
);

alter table public.suplimente_contor enable row level security;
-- Fără politici: doar serverul (cheia de service) citește și scrie.

create or replace function public.suplimente_contor_adauga(p_cheie text, p_pas int default 1)
returns int
language sql
security definer
set search_path = public
as $$
  insert into public.suplimente_contor (cheie, numar)
  values (p_cheie, greatest(p_pas, 0))
  on conflict (cheie) do update
    set numar = greatest(public.suplimente_contor.numar + p_pas, 0), actualizat = now()
  returning numar;
$$;

revoke all on function public.suplimente_contor_adauga(text, int) from public, anon, authenticated;

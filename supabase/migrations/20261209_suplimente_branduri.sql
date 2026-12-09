-- Cântarul suplimentelor: memoria pe branduri.
-- Ce declară un brand pentru toate produsele (fabrică GMP, testare, fondator), găsit de căutarea automată,
-- se păstrează aici și se refolosește, ca scorurile aceluiași brand să nu sară de la o căutare la alta.
create table if not exists public.suplimente_branduri (
  cheie      text primary key,             -- numele brandului normalizat (ex. „swanson”)
  nume       text not null,
  bifate     jsonb not null default '[]',  -- doar criterii de brand: fab*, t*, i1, i3
  motive     jsonb not null default '{}',
  actualizat timestamptz not null default now()
);

alter table public.suplimente_branduri enable row level security;
-- Fără politici: doar serverul (cheia de service) citește și scrie.

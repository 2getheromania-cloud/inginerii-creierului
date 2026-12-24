-- Textul extras o singură dată din PDF-urile și documentele Word ale clienților (PFI, analize),
-- ca Asistentul Virtual IC să nu mai citească de fiecare dată PDF-ul întreg. Doar adminii și serverul.
create table if not exists public.avic_text_fisiere (
  cheie       text primary key,          -- 'tabla:<id atașament>' sau 'documents:<id document>'
  nume        text not null default '',
  text        text not null default '',
  pagini      int,
  metoda      text not null,             -- 'pdf-text' | 'docx' | 'scanat' (fără text: se citește vizual)
  bytes       bigint,
  extras_la   timestamptz not null default now()
);
alter table public.avic_text_fisiere enable row level security;
drop policy if exists avic_text_fisiere_admin on public.avic_text_fisiere;
create policy avic_text_fisiere_admin on public.avic_text_fisiere for all using (public.is_admin()) with check (public.is_admin());
select 'text fisiere ok' as rezultat;

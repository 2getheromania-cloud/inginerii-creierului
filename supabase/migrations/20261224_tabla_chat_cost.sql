-- Costul fiecărui răspuns din chatul Tabla (tokeni și dolari estimați)
alter table public.tabla_chat_messages
  add column if not exists model text,
  add column if not exists tokeni jsonb,
  add column if not exists cost_usd numeric(10,4);
select 'cost ok' as rezultat;

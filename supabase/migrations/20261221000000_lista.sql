-- Uma linha por alteração do grupo; os itens de fábrica ficam no index.html.
create table public.lista (
  col   text  not null check (col in ('marcados','removidos','extras','qtd','leva')),
  id    text  not null check (id ~ '^[a-z0-9]{1,40}$'),
  dados jsonb not null check (jsonb_typeof(dados) = 'object' and length(dados::text) <= 600),
  primary key (col, id)
);

alter table public.lista enable row level security;
revoke all on public.lista from anon, authenticated;
grant select, insert, update, delete on public.lista to authenticated;

-- Só o usuário do grupo (quem digitou a senha) lê e escreve.
create policy grupo on public.lista for all to authenticated
  using ((select auth.jwt() ->> 'email') = 'grupo@chacara.example')
  with check ((select auth.jwt() ->> 'email') = 'grupo@chacara.example');

alter publication supabase_realtime add table public.lista;

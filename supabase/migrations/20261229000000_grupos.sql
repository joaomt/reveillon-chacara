-- Grupos criados na página. Grupo excluído vira uma linha em "removidos" com id 'grupo' || id.
alter table public.lista
  drop constraint lista_col_check,
  add constraint lista_col_check check (col in ('marcados','removidos','extras','qtd','leva','grupos'));

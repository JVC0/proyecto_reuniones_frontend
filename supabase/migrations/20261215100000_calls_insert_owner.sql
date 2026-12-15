-- Permite al dueño de una reunión crear su llamada desde el navegador.
-- El resto de columnas y tablas sigue siendo solo del backend.

grant insert on public.calls to authenticated;

create policy calls_insert_owner on public.calls
  for insert to authenticated
  with check (
    exists (
      select 1 from public."Docs" d
      where d.id = calls.doc_id and d.owner_id = (select auth.uid())
    )
  );

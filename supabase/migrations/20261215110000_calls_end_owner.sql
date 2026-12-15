-- El dueño de la reunión puede terminar su llamada desde el navegador.
-- Solo puede cambiar el estado; el resto de columnas sigue siendo del backend.

grant update (status) on public.calls to authenticated;

drop policy if exists calls_update_owner on public.calls;

create policy calls_update_owner on public.calls
  for update to authenticated
  using (
    exists (
      select 1 from public."Docs" d
      where d.id = doc_id and d.owner_id = (select auth.uid())
    )
  )
  with check (
    status = 'terminada'
    and exists (
      select 1 from public."Docs" d
      where d.id = doc_id and d.owner_id = (select auth.uid())
    )
  );

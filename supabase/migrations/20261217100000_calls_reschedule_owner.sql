-- El dueño de la reunión puede cambiar la fecha y hora de su llamada programada
-- (scheduled_at) sin cambiar su estado: "programada" pasa a ser un estado permitido
-- al escribir. El resto de columnas sigue siendo del backend.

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
    status in ('programada', 'en_vivo', 'terminada')
    and exists (
      select 1 from public."Docs" d
      where d.id = doc_id and d.owner_id = (select auth.uid())
    )
  );

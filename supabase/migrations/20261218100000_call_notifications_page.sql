begin;

-- Notificaciones de llamadas por tandas: las ajenas sin eliminar, las más nuevas
-- primero. "total" cuenta todas, para el número de la campana y "Cargar más".
create function public.my_call_notifications(p_limit integer)
returns table (
  meeting_id bigint,
  code text,
  title text,
  host_name text,
  status text,
  scheduled_at timestamptz,
  participants integer,
  is_host boolean,
  invited boolean,
  dismissed boolean,
  started_at timestamptz,
  total bigint
)
language sql
stable
security definer
set search_path = ''
as $$
  with me as (
    -- Sin correo confirmado, registrarse con el correo de otro daría sus invitaciones.
    select u.id,
           case when u.email_confirmed_at is not null then lower(u.email) end as email
    from auth.users u
    where u.id = (select auth.uid())
  )
  select c.doc_id, c.code, d.titulo, p.username, c.status, c.scheduled_at, c.participants,
         false, i.invited, false, c.started_at, count(*) over ()
  from me
  cross join public.calls c
  join public."Docs" d on d.id = c.doc_id
  left join public.profiles p on p.id = d.owner_id
  cross join lateral (
    select exists (
      select 1 from unnest(c.invitees) as email where lower(email) = me.email
    ) as invited
  ) i
  where c.status in ('en_vivo', 'programada')
    and c.expires_at > now()
    and d.owner_id is distinct from me.id
    and (
      i.invited
      or exists (
        select 1 from public.workspace_members m
        where m.workspace_id = d.workspace_id and m.user_id = me.id
      )
      or exists (
        select 1 from public.workspaces w
        where w.id = d.workspace_id and w.created_by = me.id
      )
    )
    and not exists (
      select 1 from public.call_dismissals x
      where x.user_id = me.id and x.doc_id = c.doc_id
    )
  order by c.created_at desc, c.doc_id desc
  limit greatest(p_limit, 0)
$$;

revoke execute on function public.my_call_notifications(integer) from public, anon;
grant execute on function public.my_call_notifications(integer) to authenticated;

commit;

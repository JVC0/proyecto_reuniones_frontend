-- Hora de inicio de las llamadas y búsqueda de cuentas por correo.

begin;

alter table public.calls add column started_at timestamptz;

create or replace function public.expire_call_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status not in ('programada', 'en_vivo') then
    new.code := null;
  end if;
  if new.status = 'en_vivo' and new.started_at is null then
    new.started_at := now();
  end if;
  -- Una llamada programada cuenta las 12 horas desde su hora.
  if tg_op = 'INSERT' or new.scheduled_at is distinct from old.scheduled_at then
    new.expires_at := coalesce(new.scheduled_at, now()) + interval '12 hours';
  end if;
  return new;
end
$$;

-- Cambia las columnas que devuelve: hay que borrarla y crearla otra vez.
drop function public.my_open_calls();

create function public.my_open_calls()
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
  started_at timestamptz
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
         coalesce(d.owner_id = me.id, false), i.invited,
         exists (
           select 1 from public.call_dismissals x
           where x.user_id = me.id and x.doc_id = c.doc_id
         ),
         c.started_at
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
    and (
      d.owner_id = me.id
      or i.invited
      or exists (
        select 1 from public.workspace_members m
        where m.workspace_id = d.workspace_id and m.user_id = me.id
      )
      or exists (
        select 1 from public.workspaces w
        where w.id = d.workspace_id and w.created_by = me.id
      )
    )
  order by c.created_at desc
$$;

revoke execute on function public.my_open_calls() from public, anon;
grant execute on function public.my_open_calls() to authenticated;

-- Cuáles de estos correos tienen cuenta, y con qué nombre de usuario. Los perfiles
-- solo los lee su dueño, de ahí "security definer". Revela quién está registrado
-- (como ya hace add_workspace_member): solo con sesión y 50 correos como mucho.
create function public.find_accounts_by_email(p_emails text[])
returns table (email text, username text)
language sql
stable
security definer
set search_path = ''
as $$
  select lower(u.email), p.username
  from auth.users u
  join public.profiles p on p.id = u.id
  where u.email_confirmed_at is not null
    and lower(u.email) in (select lower(e) from unnest(p_emails[1:50]) as e)
$$;

revoke execute on function public.find_accounts_by_email(text[]) from public, anon;
grant execute on function public.find_accounts_by_email(text[]) to authenticated;

commit;

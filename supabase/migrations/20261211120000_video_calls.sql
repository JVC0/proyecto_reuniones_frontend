-- Llamadas en vivo. Una llamada es una fila de "Docs" (así hereda permisos,
-- espacio de trabajo y transcripción) más sus datos propios en "calls".
-- Solo añade: no toca "Docs" ni su columna state.
-- Escribe únicamente el backend, con la clave de servicio.

create table public.calls (
  doc_id bigint primary key references public."Docs" (id) on delete cascade,
  -- Temporal: se borra al terminar la llamada y deja de valer en expires_at.
  code text unique,
  expires_at timestamptz not null default now() + interval '12 hours',
  room_name text not null unique,
  status text not null default 'programada'
    check (status in ('programada', 'en_vivo', 'procesando', 'terminada', 'error')),
  recording boolean not null default false,
  auto_record boolean not null default true,
  record_video boolean not null default false,
  transcribe boolean not null default true,
  waiting_room boolean not null default true,
  scheduled_at timestamptz,
  invitees text[] not null default '{}',
  participants integer not null default 0,
  externals integer not null default 0,
  duration_seconds integer,
  created_at timestamptz not null default now()
);

create function public.expire_call_code()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status not in ('programada', 'en_vivo') then
    new.code := null;
  end if;
  -- Una llamada programada cuenta las 12 horas desde su hora.
  if tg_op = 'INSERT' or new.scheduled_at is distinct from old.scheduled_at then
    new.expires_at := coalesce(new.scheduled_at, now()) + interval '12 hours';
  end if;
  return new;
end
$$;

create trigger calls_expire_code
  before insert or update on public.calls
  for each row execute function public.expire_call_code();

alter table public.calls enable row level security;

revoke all on public.calls from anon, authenticated;
grant select on public.calls to authenticated;

-- La seguridad por filas de "Docs" se aplica dentro de la subconsulta.
create policy calls_select_visible on public.calls
  for select to authenticated
  using (exists (select 1 from public."Docs" d where d.id = calls.doc_id));

-- Notificaciones que cada persona ha eliminado. No afecta a las de los demás.
create table public.call_dismissals (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  doc_id bigint not null references public.calls (doc_id) on delete cascade,
  primary key (user_id, doc_id)
);

create index call_dismissals_doc_id_idx on public.call_dismissals (doc_id);

alter table public.call_dismissals enable row level security;
revoke all on public.call_dismissals from anon, authenticated;
grant select, insert on public.call_dismissals to authenticated;

create policy call_dismissals_select_own on public.call_dismissals
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy call_dismissals_insert_own on public.call_dismissals
  for insert to authenticated
  with check (user_id = (select auth.uid()));

-- Llamadas abiertas del usuario: las que organiza, las de sus espacios de trabajo
-- y aquellas a las que le han invitado por correo. Es "security definer" porque
-- un invitado no puede leer la reunión; por eso solo devuelve lo necesario para
-- entrar y nada de su contenido.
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
  dismissed boolean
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
         )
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

create index calls_open_idx on public.calls (created_at desc)
  where status in ('en_vivo', 'programada');

-- Solicitudes de entrada de invitados, con la fecha en que aceptaron la grabación.
create table public.call_requests (
  id uuid primary key default gen_random_uuid(),
  doc_id bigint not null references public.calls (doc_id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  secret_hash text not null,
  user_id uuid references public.profiles (id) on delete set null,
  consent_at timestamptz not null,
  status text not null default 'esperando'
    check (status in ('esperando', 'admitido', 'rechazado')),
  created_at timestamptz not null default now()
);

create index call_requests_doc_id_idx on public.call_requests (doc_id);
create index call_requests_user_id_idx on public.call_requests (user_id);

-- Sin políticas: ningún cliente lee ni escribe esta tabla.
alter table public.call_requests enable row level security;
revoke all on public.call_requests from anon, authenticated;

-- Invitaciones a un workspace: la persona entra en "workspace_members" solo cuando
-- las acepta. Mientras tanto vive aquí, y nada que lea "workspace_members" (el
-- backend, my_open_calls, la seguridad de "Docs") le da acceso.
-- Todo pasa por funciones; ningún cliente lee ni escribe la tabla directamente.

begin;

create table public.workspace_invitations (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('editor', 'viewer')),
  invited_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create index workspace_invitations_user_id_idx on public.workspace_invitations (user_id);

alter table public.workspace_invitations enable row level security;
revoke all on public.workspace_invitations from anon, authenticated;

-- Invitar (solo el propietario). Busca por correo o usuario, como add_workspace_member.
create function public.invite_workspace_member(
  p_workspace uuid,
  p_identifier text,
  p_role text default 'viewer'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid;
  v_ident text := lower(trim(p_identifier));
  v_id uuid;
begin
  if public.workspace_role(p_workspace) is distinct from 'owner' then
    raise exception 'Solo el propietario puede invitar personas a este workspace.'
      using errcode = '42501';
  end if;
  if p_role not in ('editor', 'viewer') then
    raise exception 'Rol no válido.' using errcode = '22023';
  end if;
  select id into v_user from public.profiles
  where lower(email) = v_ident or lower(username) = v_ident
  limit 1;
  if v_user is null then
    raise exception 'No hay ningún usuario registrado con ese email o nombre.'
      using errcode = 'P0002';
  end if;
  if exists (
    select 1 from public.workspace_members m
    where m.workspace_id = p_workspace and m.user_id = v_user
  ) then
    raise exception 'Esa persona ya es miembro del workspace.' using errcode = '23505';
  end if;
  insert into public.workspace_invitations (workspace_id, user_id, role, invited_by)
  values (p_workspace, v_user, p_role, (select auth.uid()))
  on conflict (workspace_id, user_id)
    do update set role = excluded.role, invited_by = excluded.invited_by, created_at = now()
  returning id into v_id;
  return v_id;
end
$$;

-- Mis invitaciones. Es "security definer" porque quien las recibe aún no puede
-- leer el workspace ni el perfil de quien invita.
create function public.my_workspace_invitations()
returns table (
  id uuid,
  workspace_id uuid,
  workspace_name text,
  inviter_name text,
  role text,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
  select i.id, i.workspace_id, w.name, p.username, i.role, i.created_at
  from public.workspace_invitations i
  join public.workspaces w on w.id = i.workspace_id
  left join public.profiles p on p.id = i.invited_by
  where i.user_id = (select auth.uid())
  order by i.created_at desc
$$;

-- Invitaciones pendientes de un workspace, para su propietario.
create function public.workspace_pending_invitations(p_workspace uuid)
returns table (
  id uuid,
  user_id uuid,
  username text,
  email text,
  role text,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if public.workspace_role(p_workspace) is distinct from 'owner' then
    raise exception 'Solo el propietario puede ver las invitaciones.' using errcode = '42501';
  end if;
  return query
    select i.id, i.user_id, p.username, p.email, i.role, i.created_at
    from public.workspace_invitations i
    join public.profiles p on p.id = i.user_id
    where i.workspace_id = p_workspace
    order by i.created_at;
end
$$;

-- Aceptar: se entra en el workspace y la invitación desaparece, todo a la vez.
create function public.accept_workspace_invitation(p_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_inv public.workspace_invitations;
begin
  select * into v_inv from public.workspace_invitations
  where id = p_id and user_id = (select auth.uid())
  for update;
  if not found then
    raise exception 'La invitación ya no existe.' using errcode = 'P0002';
  end if;
  insert into public.workspace_members (workspace_id, user_id, role)
  values (v_inv.workspace_id, v_inv.user_id, v_inv.role)
  on conflict (workspace_id, user_id) do update set role = excluded.role;
  delete from public.workspace_invitations where id = p_id;
  return v_inv.workspace_id;
end
$$;

create function public.reject_workspace_invitation(p_id uuid)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from public.workspace_invitations
  where id = p_id and user_id = (select auth.uid())
$$;

-- Cancelar una invitación enviada (solo el propietario del workspace).
create function public.cancel_workspace_invitation(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_workspace uuid;
begin
  select workspace_id into v_workspace from public.workspace_invitations where id = p_id;
  if v_workspace is null then
    return;
  end if;
  if public.workspace_role(v_workspace) is distinct from 'owner' then
    raise exception 'Solo el propietario puede cancelar invitaciones.' using errcode = '42501';
  end if;
  delete from public.workspace_invitations where id = p_id;
end
$$;

revoke execute on function
  public.invite_workspace_member(uuid, text, text),
  public.my_workspace_invitations(),
  public.workspace_pending_invitations(uuid),
  public.accept_workspace_invitation(uuid),
  public.reject_workspace_invitation(uuid),
  public.cancel_workspace_invitation(uuid)
from public, anon;

grant execute on function
  public.invite_workspace_member(uuid, text, text),
  public.my_workspace_invitations(),
  public.workspace_pending_invitations(uuid),
  public.accept_workspace_invitation(uuid),
  public.reject_workspace_invitation(uuid),
  public.cancel_workspace_invitation(uuid)
to authenticated;

commit;

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import {
  CalendarIcon,
  CloseIcon,
  FolderIcon,
  LockIcon,
  LogoutIcon,
  MenuIcon,
  MicIcon,
  PlusIcon,
  TagIcon,
  TextIcon,
  UsersIcon,
} from './Icons';
import Avatar from './Avatar';
import CallPopup from './CallPopup';
import NotificationBell from './NotificationBell';
import Modal from './Modal';
import EditProfileForm from './EditProfileForm';
import NewWorkspaceForm from './NewWorkspaceForm';
import ThemePicker from './ThemePicker';
import { OpenCallsContext, useOpenCallsState } from '../lib/openCalls';
import { supabase } from '../lib/supabase';
import { fetchProfile, uploadPendingAvatar, type Profile } from '../lib/profile';
import { PRIVATE_FILTER } from '../lib/workspaces';
import { useWorkspacesState, WorkspacesContext } from '../lib/workspacesContext';

function NavItem({
  to,
  active,
  onClick,
  children,
}: {
  to: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={`relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${
        active
          ? 'marker font-semibold'
          : 'text-on-chrome/75 hover:bg-on-chrome/8 hover:text-on-chrome'
      }`}
    >
      {children}
    </Link>
  );
}

interface AppShellProps {
  session: Session;
  notify: (text: string) => void;
}

export default function AppShell({ session, notify }: AppShellProps) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [newWorkspaceOpen, setNewWorkspaceOpen] = useState(false);
  const { id: userId, email: userEmail } = session.user;
  const workspacesState = useWorkspacesState(userId);
  const openCalls = useOpenCallsState(workspacesState.workspaces);
  const scheduled = openCalls.calls.filter((c) => c.status === 'programada').length;
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === '/';
  const wsFilter = new URLSearchParams(location.search).get('ws');

  useEffect(() => {
    let active = true;
    fetchProfile(userId)
      .then((p) => {
        if (active) setProfile(p);
        return userEmail ? uploadPendingAvatar(userId, userEmail) : null;
      })
      .then((p) => {
        if (active && p) setProfile(p);
      })
      .catch((err: Error) => console.error('Could not load the profile', err));
    return () => {
      active = false;
    };
  }, [userId, userEmail]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawerOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [drawerOpen]);

  const closeProfile = useCallback(() => setProfileOpen(false), []);
  const closeNewWorkspace = useCallback(() => setNewWorkspaceOpen(false), []);
  const closeDrawer = () => setDrawerOpen(false);

  const sidebar = (
    <nav
      aria-label="Principal"
      className="flex h-full flex-col border-r border-on-chrome/10 bg-chrome text-on-chrome"
    >
      <div className="flex h-16 shrink-0 items-center gap-3 px-5">
        <span className="flex size-9 items-center justify-center rounded-xl marker">
          <MicIcon size={20} />
        </span>
        <span className="flex-1 font-display text-xl font-bold tracking-tight">Reuniones</span>
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={closeDrawer}
          className="flex size-9 items-center justify-center rounded-lg text-on-chrome/70 hover:bg-on-chrome/10 lg:hidden"
        >
          <CloseIcon size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <NavItem to="/" active={isHome && !wsFilter} onClick={closeDrawer}>
          <TextIcon size={18} />
          Todas las reuniones
        </NavItem>
        <NavItem
          to={`/?ws=${PRIVATE_FILTER}`}
          active={isHome && wsFilter === PRIVATE_FILTER}
          onClick={closeDrawer}
        >
          <LockIcon size={18} />
          Privadas
        </NavItem>
        <NavItem
          to="/programadas"
          active={location.pathname === '/programadas'}
          onClick={closeDrawer}
        >
          <CalendarIcon size={18} />
          <span className="flex-1">Programadas</span>
          {scheduled > 0 && <span className="text-xs">{scheduled}</span>}
        </NavItem>
        <NavItem to="/temas" active={location.pathname === '/temas'} onClick={closeDrawer}>
          <TagIcon size={18} />
          Temas
        </NavItem>

        <div className="flex items-center pb-1 pl-3 pr-1 pt-5">
          <p className="flex-1 text-[11px] font-semibold text-on-chrome/65">
            Espacios de trabajo
          </p>
          <button
            type="button"
            aria-label="Nuevo espacio de trabajo"
            onClick={() => {
              setNewWorkspaceOpen(true);
              closeDrawer();
            }}
            className="flex size-8 items-center justify-center rounded-lg text-on-chrome/70 hover:bg-on-chrome/10 hover:text-on-chrome"
          >
            <PlusIcon size={18} />
          </button>
        </div>
        {workspacesState.loaded && workspacesState.workspaces.length === 0 && (
          <p className="px-3 py-1 text-xs text-on-chrome/65">
            Crea un espacio para compartir reuniones con otras personas.
          </p>
        )}
        {workspacesState.workspaces.map((ws) => (
          <NavItem
            key={ws.id}
            to={`/?ws=${ws.id}`}
            active={isHome && wsFilter === ws.id}
            onClick={closeDrawer}
          >
            <FolderIcon size={18} />
            <span className="min-w-0 flex-1 truncate">{ws.name}</span>
            {ws.role !== 'owner' && (
              <UsersIcon size={14} className="shrink-0 text-on-chrome/65" />
            )}
          </NavItem>
        ))}
      </div>

      <div className="shrink-0 border-t border-on-chrome/15 p-3">
        <button
          type="button"
          onClick={() => {
            setProfileOpen(true);
            closeDrawer();
          }}
          disabled={!profile}
          aria-label="Editar perfil"
          className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition hover:bg-on-chrome/8 disabled:opacity-60"
        >
          <Avatar url={profile?.avatar_url} name={profile?.username} size={36} />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-semibold text-on-chrome">
              {profile?.username ?? '…'}
            </span>
            <span className="block truncate text-xs text-on-chrome/60">{userEmail}</span>
          </span>
        </button>
        <ThemePicker />
        <button
          type="button"
          onClick={() => supabase.auth.signOut()}
          className="mt-1 flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-on-chrome/75 transition hover:bg-on-chrome/8 hover:text-on-chrome"
        >
          <LogoutIcon size={18} />
          Cerrar sesión
        </button>
      </div>
    </nav>
  );

  return (
    <WorkspacesContext value={workspacesState}>
    <OpenCallsContext value={openCalls}>
    <div className="flex h-dvh bg-background">
      <aside className="hidden w-64 shrink-0 lg:block">{sidebar}</aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={closeDrawer} />
          <aside
            className="absolute inset-y-0 left-0 w-72 max-w-[85vw] shadow-xl"
            style={{ paddingTop: 'env(safe-area-inset-top)' }}
          >
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="flex shrink-0 items-center gap-2 bg-chrome px-2 text-on-chrome lg:hidden"
          style={{
            paddingTop: 'env(safe-area-inset-top)',
            height: 'calc(3.5rem + env(safe-area-inset-top))',
          }}
        >
          <button
            type="button"
            aria-label="Abrir menú"
            aria-expanded={drawerOpen}
            onClick={() => setDrawerOpen(true)}
            className="flex size-11 items-center justify-center rounded-lg hover:bg-on-chrome/10"
          >
            <MenuIcon size={22} />
          </button>
          <span className="flex size-8 items-center justify-center rounded-lg marker">
            <MicIcon size={18} />
          </span>
          <span className="flex-1 font-display text-xl font-bold tracking-tight">Reuniones</span>
          <NotificationBell className="hover:bg-on-chrome/10" />
        </header>

        <div className="hidden shrink-0 justify-end px-5 pt-3 lg:flex">
          <NotificationBell className="border border-accent bg-surface text-dark shadow-sm" />
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <Outlet />
        </div>
      </div>

      <CallPopup />

      {profileOpen && profile && (
        <Modal title="Editar perfil" onClose={closeProfile}>
          <EditProfileForm
            profile={profile}
            notify={notify}
            onSaved={(p) => {
              setProfile(p);
              setProfileOpen(false);
            }}
          />
        </Modal>
      )}

      {newWorkspaceOpen && (
        <Modal title="Nuevo espacio de trabajo" onClose={closeNewWorkspace}>
          <NewWorkspaceForm
            userId={userId}
            notify={notify}
            onCreated={(ws) => {
              setNewWorkspaceOpen(false);
              notify('Espacio creado. Añade personas para compartir sus reuniones.');
              navigate(`/?ws=${ws.id}`, { state: { openSettings: true } });
            }}
          />
        </Modal>
      )}
    </div>
    </OpenCallsContext>
    </WorkspacesContext>
  );
}

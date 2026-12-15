import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { LogoutIcon, PlusIcon } from './Icons';
import Avatar from './Avatar';
import CallPopup from './CallPopup';
import NotificationBell from './NotificationBell';
import Modal from './Modal';
import EditProfileForm from './EditProfileForm';
import ThemePicker from './ThemePicker';
import { OpenCallsContext, useOpenCallsState } from '../lib/openCalls';
import { supabase } from '../lib/supabase';
import { fetchProfile, uploadPendingAvatar, type Profile } from '../lib/profile';
import { useWorkspacesState, WorkspacesContext } from '../lib/workspacesContext';
import { useDismiss } from '../lib/useDismiss';

function NavItem({
  to,
  active,
  children,
}: {
  to: string;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      aria-current={active ? 'page' : undefined}
      className={`flex h-11 shrink-0 items-center gap-1.5 border-b-[3px] px-3 text-[15px] transition ${
        active
          ? 'border-primary font-semibold text-dark'
          : 'border-transparent text-muted hover:text-dark'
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
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const { id: userId, email: userEmail } = session.user;
  const workspacesState = useWorkspacesState(userId);
  const openCalls = useOpenCallsState(workspacesState.workspaces);
  const scheduled = openCalls.calls.filter((c) => c.status === 'programada').length;
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === '/';

  // HomePage abre el formulario al ver este estado.
  const newMeeting = () =>
    navigate(
      { pathname: '/', search: isHome ? location.search : '' },
      { state: { newMeeting: true } },
    );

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

  useDismiss(menuRef, menuOpen, () => setMenuOpen(false), 'bubble');

  const closeProfile = useCallback(() => setProfileOpen(false), []);

  return (
    <WorkspacesContext value={workspacesState}>
    <OpenCallsContext value={openCalls}>
    <div className="flex h-dvh flex-col bg-background">
      <header
        className="relative z-20 shrink-0 border-b border-accent bg-surface"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="flex flex-wrap items-center gap-x-2 px-3 sm:px-6 lg:h-16 lg:flex-nowrap">
          <Link to="/" className="flex h-14 flex-1 items-center text-xl font-bold text-dark lg:mr-6 lg:flex-none">
            Reuniones
          </Link>
          <nav
            aria-label="Principal"
            className="order-last flex w-full overflow-x-auto lg:order-0 lg:w-auto lg:flex-1"
          >
            <NavItem to="/" active={isHome}>
              Agenda
            </NavItem>
            <NavItem to="/programadas" active={location.pathname === '/programadas'}>
              Programadas
              {scheduled > 0 && <span className="text-xs tabular-nums">{scheduled}</span>}
            </NavItem>
            <NavItem to="/temas" active={location.pathname === '/temas'}>
              Temas
            </NavItem>
          </nav>

          <button
            type="button"
            onClick={newMeeting}
            aria-label="Nueva reunión"
            className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-on-primary transition active:scale-[0.98] sm:px-4"
          >
            <PlusIcon size={20} />
            <span className="hidden sm:inline">Nueva reunión</span>
          </button>
          <NotificationBell className="text-dark hover:bg-light" />

          <div ref={menuRef} className="relative">
            <button
              type="button"
              aria-label="Tu cuenta"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen((o) => !o)}
              className="flex size-11 items-center justify-center rounded-full hover:bg-light"
            >
              <Avatar url={profile?.avatar_url} name={profile?.username} size={36} />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full z-30 mt-2 w-64 rounded-xl border border-accent bg-surface p-1.5 text-dark shadow-xl">
                <div className="px-2.5 py-2">
                  <p className="truncate text-sm font-semibold">{profile?.username ?? '…'}</p>
                  <p className="truncate text-xs text-muted">{userEmail}</p>
                </div>
                <button
                  type="button"
                  disabled={!profile}
                  onClick={() => {
                    setProfileOpen(true);
                    setMenuOpen(false);
                  }}
                  className="flex h-10 w-full items-center rounded-lg px-2.5 text-sm font-medium hover:bg-light disabled:opacity-60"
                >
                  Editar perfil
                </button>
                <div className="my-1.5 border-t border-accent pt-2">
                  <ThemePicker />
                </div>
                <div className="border-t border-accent pt-1.5">
                  <button
                    type="button"
                    onClick={() => supabase.auth.signOut()}
                    className="flex h-10 w-full items-center gap-3 rounded-lg px-2.5 text-sm font-medium hover:bg-light"
                  >
                    <LogoutIcon size={18} />
                    Cerrar sesión
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <Outlet />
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
    </div>
    </OpenCallsContext>
    </WorkspacesContext>
  );
}

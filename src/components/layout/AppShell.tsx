import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, Outlet, useLocation, useNavigate } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { LogoutIcon, PlusIcon } from '../ui/Icons';
import Avatar from '../profile/Avatar';
import CallPopup from '../calls/CallPopup';
import NotificationBell from './NotificationBell';
import Modal from '../ui/Modal';
import EditProfileForm from '../profile/EditProfileForm';
import ThemePicker from '../profile/ThemePicker';
import { InvitationsContext, useInvitationsState } from '../../lib/workspaces/invitations';
import { OpenCallsContext, useOpenCallsState } from '../../lib/calls/openCalls';
import { supabase } from '../../lib/shared/supabase';
import { fetchProfile, uploadPendingAvatar, type Profile } from '../../lib/account/profile';
import { useWorkspacesState, WorkspacesContext } from '../../lib/workspaces/workspacesContext';
import { useDismiss } from '../../lib/shared/useDismiss';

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
  const invitations = useInvitationsState();
  const location = useLocation();
  const navigate = useNavigate();
  const isHome = location.pathname === '/';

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
    <InvitationsContext value={invitations}>
    <div className="flex h-dvh flex-col bg-background">
      <header
        className="relative z-20 shrink-0 border-b border-accent bg-surface"
        style={{ paddingTop: 'env(safe-area-inset-top)' }}
      >
        <div className="flex flex-wrap items-center gap-x-2 px-3 sm:px-6 lg:h-16 lg:flex-nowrap">
          <Link to="/" className="flex h-14 flex-1 items-center text-xl font-bold text-dark lg:flex-1">
            Reuniones
          </Link>

          <button
            type="button"
            onClick={newMeeting}
            aria-label="Nueva reunión"
            className="flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-sm font-semibold text-on-primary transition active:scale-[0.98] sm:px-4"
          >
            <PlusIcon size={20} />
            <span className="hidden sm:inline">Nueva reunión</span>
          </button>
          <NotificationBell className="text-dark hover:bg-light" notify={notify} />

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
              <div className="absolute right-0 top-full z-30 mt-2 w-64 rounded-xl border border-accent bg-surface p-1.5 text-dark shadow-xl origin-top-right motion-safe:animate-pop-in">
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
    </InvitationsContext>
    </OpenCallsContext>
    </WorkspacesContext>
  );
}

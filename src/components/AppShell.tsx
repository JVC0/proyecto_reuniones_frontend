import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import type { Session } from '@supabase/supabase-js';
import { CloseIcon, LogoutIcon, MenuIcon, MicIcon, TextIcon } from './Icons';
import Avatar from './Avatar';
import Modal from './Modal';
import EditProfileForm from './EditProfileForm';
import ThemePicker from './ThemePicker';
import { supabase } from '../lib/supabase';
import { fetchProfile, uploadPendingAvatar, type Profile } from '../lib/profile';

interface AppShellProps {
  session: Session;
  notify: (text: string) => void;
}

export default function AppShell({ session, notify }: AppShellProps) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { id: userId, email: userEmail } = session.user;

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
  const closeDrawer = () => setDrawerOpen(false);

  const sidebar = (
    <nav aria-label="Principal" className="flex h-full flex-col bg-chrome text-on-chrome">
      <div className="flex h-16 shrink-0 items-center gap-3 px-5">
        <span className="flex size-9 items-center justify-center rounded-xl bg-accent text-on-accent">
          <MicIcon size={20} />
        </span>
        <span className="flex-1 text-[17px] font-bold tracking-tight">Reuniones</span>
        <button
          type="button"
          aria-label="Cerrar menú"
          onClick={closeDrawer}
          className="flex size-9 items-center justify-center rounded-lg text-on-chrome/70 hover:bg-white/10 lg:hidden"
        >
          <CloseIcon size={20} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-4">
        <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-on-chrome/50">
          Espacio de trabajo
        </p>
        <NavLink
          to="/"
          onClick={closeDrawer}
          className={({ isActive }) =>
            `relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium transition ${
              isActive
                ? 'bg-white/10 text-on-chrome before:absolute before:inset-y-2 before:left-0 before:w-0.75 before:rounded-full before:bg-accent'
                : 'text-on-chrome/75 hover:bg-white/5 hover:text-on-chrome'
            }`
          }
        >
          <TextIcon size={18} />
          Mis reuniones
        </NavLink>
      </div>

      <div className="shrink-0 border-t border-white/10 p-3">
        <button
          type="button"
          onClick={() => {
            setProfileOpen(true);
            closeDrawer();
          }}
          disabled={!profile}
          aria-label="Editar perfil"
          className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition hover:bg-white/5 disabled:opacity-60"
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
          className="mt-1 flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium text-on-chrome/75 transition hover:bg-white/5 hover:text-on-chrome"
        >
          <LogoutIcon size={18} />
          Cerrar sesión
        </button>
      </div>
    </nav>
  );

  return (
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
            className="flex size-11 items-center justify-center rounded-lg hover:bg-white/10"
          >
            <MenuIcon size={22} />
          </button>
          <span className="flex size-8 items-center justify-center rounded-lg bg-accent text-on-accent">
            <MicIcon size={18} />
          </span>
          <span className="text-[17px] font-bold tracking-tight">Reuniones</span>
        </header>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <Outlet />
        </div>
      </div>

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
  );
}

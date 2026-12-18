import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import AppShell from './components/layout/AppShell';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/shared/supabase';
import { takeAuthErrorFromUrl } from './lib/account/google';
import { TEST_SERVER } from './lib/calls/calls';
import { useToast } from './components/ui/Toast';
import Spinner from './components/ui/Spinner';
import LoginPage from './screens/LoginPage';
import RegisterPage from './screens/RegisterPage';
import HomePage from './screens/HomePage';
import MeetingPage from './screens/MeetingPage';
import ThemesPage from './screens/ThemesPage';
import NotificationsPage from './screens/NotificationsPage';
import WorkspacesPage from './screens/WorkspacesPage';

const CallPage = lazy(() => import('./screens/CallPage'));
const GuestPage = lazy(() => import('./screens/GuestPage'));
const CallLinkPage = lazy(() => import('./screens/CallLinkPage'));

const loading = (
  <div className="flex min-h-dvh items-center justify-center bg-background">
    <Spinner className="text-primary" />
  </div>
);

const AFTER_LOGIN_KEY = 'after-login-path';

function RedirectToLogin({ remember }: { remember: boolean }) {
  const { pathname, search } = useLocation();
  if (remember && pathname !== '/') {
    try {
      sessionStorage.setItem(AFTER_LOGIN_KEY, pathname + search);
    } catch {}
  }
  return <Navigate to="/login" replace />;
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [signedOut, setSignedOut] = useState(false);
  const [toast, notify] = useToast();
  const navigate = useNavigate();
  const loggedIn = !!session;

  useEffect(() => {
    if (!loggedIn) return;
    let target: string | null;
    try {
      target = sessionStorage.getItem(AFTER_LOGIN_KEY);
      sessionStorage.removeItem(AFTER_LOGIN_KEY);
    } catch {
      return;
    }
    if (target?.startsWith('/')) navigate(target, { replace: true });
  }, [loggedIn, navigate]);

  useEffect(() => {
    const message = takeAuthErrorFromUrl();
    if (message) notify(message);
  }, [notify]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_OUT') {
        setSignedOut(true);
        try {
          sessionStorage.clear();
        } catch {}
      }
      if (event === 'SIGNED_IN') setSignedOut(false);
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (session === undefined) return loading;

  return (
    <>
      <Routes>
        <Route
          element={
            session ? (
              <AppShell session={session} notify={notify} />
            ) : (
              <RedirectToLogin remember={!signedOut} />
            )
          }
        >
          <Route path="/" element={session && <HomePage session={session} notify={notify} />} />
          <Route
            path="/reuniones/:id"
            element={session && <MeetingPage session={session} notify={notify} />}
          />
          <Route
            path="/workspaces"
            element={session && <WorkspacesPage session={session} notify={notify} />}
          />
          <Route path="/temas" element={<ThemesPage />} />
          <Route path="/notificaciones" element={<NotificationsPage notify={notify} />} />
        </Route>

        <Route
          path="/llamadas/:id"
          element={
            session ? (
              <Suspense fallback={loading}>
                <CallPage notify={notify} />
              </Suspense>
            ) : (
              <RedirectToLogin remember={!signedOut} />
            )
          }
        />
        <Route
          path="/l/:codigo"
          element={
            TEST_SERVER ? (
              <Suspense fallback={loading}>
                <GuestPage notify={notify} />
              </Suspense>
            ) : session ? (
              <Suspense fallback={loading}>
                <CallLinkPage />
              </Suspense>
            ) : (
              <RedirectToLogin remember={!signedOut} />
            )
          }
        />

        <Route
          path="/login"
          element={!session ? <LoginPage notify={notify} /> : <Navigate to="/" replace />}
        />
        <Route
          path="/register"
          element={!session ? <RegisterPage notify={notify} /> : <Navigate to="/" replace />}
        />

        <Route path="*" element={<Navigate to={session ? '/' : '/login'} replace />} />
      </Routes>
      {toast}
    </>
  );
}

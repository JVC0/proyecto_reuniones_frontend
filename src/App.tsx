import { lazy, Suspense, useEffect, useState } from 'react';
import { Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import AppShell from './components/AppShell';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { takeAuthErrorFromUrl } from './lib/google';
import { TEST_SERVER } from './lib/calls';
import { useToast } from './components/Toast';
import Spinner from './components/Spinner';
import LoginPage from './screens/LoginPage';
import RegisterPage from './screens/RegisterPage';
import HomePage from './screens/HomePage';
import MeetingPage from './screens/MeetingPage';
import ThemesPage from './screens/ThemesPage';
import NotificationsPage from './screens/NotificationsPage';

// LiveKit pesa: solo se descarga al entrar en una llamada.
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
        // Chats with the assistant must not be left for the next account in this tab.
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
          <Route path="/temas" element={<ThemesPage />} />
          <Route path="/notificaciones" element={<NotificationsPage notify={notify} />} />
        </Route>

        {/* A pantalla completa, fuera del menú de la aplicación. */}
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
        {/* Enlace de invitación. Sin cuenta solo se entra en modo de prueba. */}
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

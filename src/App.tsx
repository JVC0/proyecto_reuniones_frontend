import { useEffect, useState } from 'react';
import { Navigate, Route, Routes } from 'react-router';
import AppShell from './components/AppShell';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './lib/supabase';
import { takeAuthErrorFromUrl } from './lib/google';
import { useToast } from './components/Toast';
import Spinner from './components/Spinner';
import LoginPage from './screens/LoginPage';
import RegisterPage from './screens/RegisterPage';
import HomePage from './screens/HomePage';
import MeetingPage from './screens/MeetingPage';

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [toast, notify] = useToast();

  useEffect(() => {
    const message = takeAuthErrorFromUrl();
    if (message) notify(message);
  }, [notify]);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  if (session === undefined) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-background">
        <Spinner className="text-primary" />
      </div>
    );
  }

  return (
    <>
      <Routes>
        <Route
          element={
            session ? (
              <AppShell session={session} notify={notify} />
            ) : (
              <Navigate to="/login" replace />
            )
          }
        >
          <Route path="/" element={session && <HomePage session={session} notify={notify} />} />
          <Route
            path="/reuniones/:id"
            element={session && <MeetingPage session={session} notify={notify} />}
          />
        </Route>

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

import { useState, type SubmitEvent } from 'react';
import { Link } from 'react-router';
import AuthLayout from '../components/layout/AuthLayout';
import Field from '../components/ui/Field';
import GoogleSection from '../components/profile/GoogleSection';
import SubmitButton from '../components/ui/SubmitButton';
import { LockIcon, MailIcon } from '../components/ui/Icons';
import { authErrorMessage } from '../lib/account/authErrors';
import { supabase } from '../lib/shared/supabase';
import { validateEmail, validatePassword } from '../lib/account/validators';

interface LoginPageProps {
  notify: (text: string) => void;
}

interface LoginErrors {
  email?: string | null;
  password?: string | null;
}

export default function LoginPage({ notify }: LoginPageProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<LoginErrors>({});
  const [loading, setLoading] = useState(false);

  const clear = (key: keyof LoginErrors) => setErrors((e) => ({ ...e, [key]: null }));

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const next: LoginErrors = {
      email: validateEmail(email),
      password: validatePassword(password),
    };
    setErrors(next);
    if (next.email || next.password) return;

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) notify(authErrorMessage(error));
    } catch {
      notify('Algo ha fallado. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      icon={LockIcon}
      title="Inicia sesión"
      subtitle="Entra para ver tus reuniones."
      footer={
        <>
          <span>¿No tienes cuenta?</span>
          <Link
            to="/register"
            className="ml-1 rounded-sm px-2 py-2 font-bold text-primary active:bg-accent/40"
          >
            Crear cuenta
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field
          label="Correo"
          icon={MailIcon}
          type="email"
          inputMode="email"
          autoComplete="email"
          enterKeyHint="next"
          value={email}
          onChange={(v) => {
            setEmail(v);
            clear('email');
          }}
          error={errors.email ?? undefined}
        />
        <Field
          label="Contraseña"
          icon={LockIcon}
          password
          autoComplete="current-password"
          enterKeyHint="done"
          value={password}
          onChange={(v) => {
            setPassword(v);
            clear('password');
          }}
          error={errors.password ?? undefined}
        />
        <SubmitButton loading={loading} className="mt-2">
          Entrar
        </SubmitButton>
      </form>
      <GoogleSection label="Continuar con Google" notify={notify} disabled={loading} />
    </AuthLayout>
  );
}

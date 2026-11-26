import { useState, type SubmitEvent } from 'react';
import { Link } from 'react-router';
import AuthLayout from '../components/AuthLayout';
import Field from '../components/Field';
import GoogleSection from '../components/GoogleSection';
import SubmitButton from '../components/SubmitButton';
import { LockIcon, MailIcon } from '../components/Icons';
import { supabase } from '../lib/supabase';
import { validateEmail, validatePassword } from '../lib/validators';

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
      if (error) notify(error.message);
    } catch {
      notify('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      icon={LockIcon}
      title="Welcome back"
      subtitle="Sign in to continue"
      footer={
        <>
          <span>Don&apos;t have an account?</span>
          <Link
            to="/register"
            className="ml-1 rounded-sm px-2 py-2 font-bold text-primary active:bg-accent/40"
          >
            Register
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <Field
          label="Email"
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
          label="Password"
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
          Log in
        </SubmitButton>
      </form>
      <GoogleSection label="Continue with Google" notify={notify} disabled={loading} />
    </AuthLayout>
  );
}

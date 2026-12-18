import { useState, type SubmitEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import AuthLayout from '../components/layout/AuthLayout';
import Field from '../components/ui/Field';
import GoogleSection from '../components/profile/GoogleSection';
import SubmitButton from '../components/ui/SubmitButton';
import AvatarPicker from '../components/profile/AvatarPicker';
import {
  BackIcon,
  LockIcon,
  LockResetIcon,
  MailIcon,
  UserIcon,
  UserPlusIcon,
} from '../components/ui/Icons';
import { redirectUrl, supabase } from '../lib/shared/supabase';
import { authErrorMessage } from '../lib/account/authErrors';
import { validateEmail, validatePassword } from '../lib/account/validators';
import { savePendingAvatar, uploadAvatar, validateUsername } from '../lib/account/profile';

interface RegisterPageProps {
  notify: (text: string) => void;
}

interface RegisterErrors {
  username?: string | null;
  email?: string | null;
  password?: string | null;
  confirm?: string | null;
}

export default function RegisterPage({ notify }: RegisterPageProps) {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [avatar, setAvatar] = useState<File | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<RegisterErrors>({});
  const [loading, setLoading] = useState(false);

  const clear = (key: keyof RegisterErrors) => setErrors((e) => ({ ...e, [key]: null }));

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const next: RegisterErrors = {
      username: validateUsername(username),
      email: validateEmail(email),
      password: validatePassword(password, 'Escribe una contraseña'),
      confirm: confirm !== password ? 'Las contraseñas no coinciden' : null,
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: { username: username.trim() },
          emailRedirectTo: redirectUrl,
        },
      });
      if (error) {
        notify(
          /database error/i.test(error.message)
            ? 'Ese nombre de usuario ya existe. Prueba con otro.'
            : authErrorMessage(error),
        );
      } else if (data.session && data.user) {
        if (avatar) {
          await uploadAvatar(data.user.id, avatar).catch(() =>
            notify('Cuenta creada, pero no se pudo subir la foto.'),
          );
        }
      } else if (!data.session) {
        if (avatar) await savePendingAvatar(email.trim(), avatar);
        notify('Cuenta creada. Confírmala desde tu correo.');
        navigate('/login');
      }
    } catch {
      notify('Algo ha fallado. Inténtalo de nuevo.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <AuthLayout
      icon={UserPlusIcon}
      title="Crear cuenta"
      subtitle="Rellena tus datos para empezar."
      header={
        <div className="px-2 pt-2">
          <Link
            to="/login"
            aria-label="Volver"
            className="flex h-12 w-12 items-center justify-center rounded-full text-dark active:bg-accent/40"
          >
            <BackIcon size={26} />
          </Link>
        </div>
      }
      footer={
        <>
          <span>¿Ya tienes cuenta?</span>
          <Link
            to="/login"
            className="ml-1 rounded-sm px-2 py-2 font-bold text-primary active:bg-accent/40"
          >
            Entrar
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        <AvatarPicker file={avatar} onChange={setAvatar} disabled={loading} />
        <Field
          label="Nombre de usuario"
          icon={UserIcon}
          autoComplete="username"
          autoCapitalize="none"
          enterKeyHint="next"
          maxLength={30}
          value={username}
          onChange={(v) => {
            setUsername(v);
            clear('username');
          }}
          error={errors.username ?? undefined}
        />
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
          autoComplete="new-password"
          enterKeyHint="next"
          value={password}
          onChange={(v) => {
            setPassword(v);
            clear('password');
          }}
          error={errors.password ?? undefined}
        />
        <Field
          label="Repite la contraseña"
          icon={LockResetIcon}
          password
          autoComplete="new-password"
          enterKeyHint="done"
          value={confirm}
          onChange={(v) => {
            setConfirm(v);
            clear('confirm');
          }}
          error={errors.confirm ?? undefined}
        />
        <SubmitButton loading={loading} className="mt-2">
          Crear cuenta
        </SubmitButton>
      </form>
      <GoogleSection label="Registrarse con Google" notify={notify} disabled={loading} />
    </AuthLayout>
  );
}

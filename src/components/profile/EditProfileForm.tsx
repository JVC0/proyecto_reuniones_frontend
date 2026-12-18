import { useEffect, useState, type SubmitEvent } from 'react';
import {
  connectGoogle,
  disconnectGoogle,
  getGoogleAccount,
  type GoogleAccount,
} from '../../lib/account/google';
import { updateProfile, uploadAvatar, validateUsername, type Profile } from '../../lib/account/profile';
import AvatarPicker from './AvatarPicker';
import Field from '../ui/Field';
import { UserIcon } from '../ui/Icons';
import Spinner from '../ui/Spinner';
import SubmitButton from '../ui/SubmitButton';

interface EditProfileFormProps {
  profile: Profile;
  onSaved: (profile: Profile) => void;
  notify: (text: string) => void;
}

export default function EditProfileForm({ profile, onSaved, notify }: EditProfileFormProps) {
  const [username, setUsername] = useState(profile.username);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [google, setGoogle] = useState<GoogleAccount | null | undefined>(undefined);
  const [googleBusy, setGoogleBusy] = useState(false);

  useEffect(() => {
    let active = true;
    getGoogleAccount().then(
      (g) => active && setGoogle(g),
      () => active && setGoogle(null),
    );
    return () => {
      active = false;
    };
  }, []);

  async function handleConnect() {
    setGoogleBusy(true);
    try {
      await connectGoogle();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo conectar Google.');
      setGoogleBusy(false);
    }
  }

  async function handleDisconnect() {
    if (!google) return;
    setGoogleBusy(true);
    try {
      await disconnectGoogle(google);
      setGoogle(null);
      notify('Cuenta de Google desconectada');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'No se pudo desconectar Google.');
    } finally {
      setGoogleBusy(false);
    }
  }

  async function handleSubmit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = username.trim();
    const problem = validateUsername(name);
    if (problem) return setError(problem);

    setSaving(true);
    try {
      let next = profile;
      if (name !== profile.username) next = await updateProfile(profile.id, { username: name });
      if (file) next = await uploadAvatar(profile.id, file);
      onSaved(next);
      notify('Perfil actualizado');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo guardar el perfil.';
      if (/nombre de usuario/i.test(msg)) setError(msg);
      else notify(msg);
    } finally {
      setSaving(false);
    }
  }

  const busy = saving || googleBusy;

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
      <AvatarPicker
        currentUrl={profile.avatar_url}
        file={file}
        onChange={setFile}
        disabled={busy}
      />
      <Field
        label="Nombre de usuario"
        icon={UserIcon}
        autoComplete="username"
        autoCapitalize="none"
        maxLength={30}
        value={username}
        onChange={(v) => {
          setUsername(v);
          setError(null);
        }}
        error={error ?? undefined}
      />

      <p className="-mt-3 pl-4 text-xs text-muted">{profile.email}</p>

      <section
        aria-label="Cuenta de Google"
        className="flex flex-col gap-3 rounded-lg border border-accent bg-background p-4"
      >
        <div className="flex items-center gap-3">
          <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-[15px] font-bold text-on-primary">
            G
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-dark">Cuenta de Google</p>
            <p className="truncate text-xs text-muted">
              {google === undefined
                ? 'Comprobando…'
                : google
                  ? `Conectada${google.email ? ` como ${google.email}` : ''}`
                  : 'Sin conectar'}
            </p>
          </div>

          {google === undefined ? (
            <Spinner className="size-4 text-primary" />
          ) : google ? (
            google.canDisconnect && (
              <button
                type="button"
                onClick={handleDisconnect}
                disabled={busy}
                className="shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold text-primary hover:bg-accent/30 active:bg-accent/40 disabled:opacity-60"
              >
                Desconectar
              </button>
            )
          ) : (
            <button
              type="button"
              onClick={handleConnect}
              disabled={busy}
              className="flex h-9 min-w-22 shrink-0 items-center justify-center rounded-full border-[1.5px] border-primary px-3 text-xs font-semibold text-dark transition active:scale-[0.98] disabled:opacity-60"
            >
              {googleBusy ? <Spinner className="size-4 text-primary" /> : 'Conectar'}
            </button>
          )}
        </div>

        {google && !google.canDisconnect && (
          <p className="text-xs text-muted">
            Entras con Google, así que no se puede desconectar.
          </p>
        )}
      </section>

      <SubmitButton loading={saving} disabled={busy}>
        Guardar
      </SubmitButton>
    </form>
  );
}

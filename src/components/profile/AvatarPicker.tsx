import { useEffect, useState } from 'react';
import { validateAvatar } from '../../lib/account/profile';
import Avatar from './Avatar';
import { CameraIcon } from '../ui/Icons';

interface AvatarPickerProps {
  currentUrl?: string | null;
  file: File | null;
  onChange: (file: File | null) => void;
  disabled?: boolean;
}

export default function AvatarPicker({ currentUrl, file, onChange, disabled }: AvatarPickerProps) {
  const [error, setError] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => {
    if (!file) return;
    let active = true;
    const reader = new FileReader();
    reader.onload = () => active && setLoaded({ file, url: reader.result as string });
    reader.readAsDataURL(file);
    return () => {
      active = false;
    };
  }, [file]);
  const preview = file && loaded?.file === file ? loaded.url : null;

  return (
    <div className="flex flex-col items-center gap-2">
      <label
        className={`relative ${disabled ? 'pointer-events-none opacity-60' : 'cursor-pointer'}`}
        aria-label="Elegir foto de perfil"
      >
        <Avatar url={preview ?? currentUrl} size={88} />
        <span className="absolute -bottom-1 -right-1 flex size-8 items-center justify-center rounded-full bg-primary text-on-primary shadow-md ring-2 ring-light">
          <CameraIcon size={16} />
        </span>

        <input
          type="file"
          accept="image/*"
          className="sr-only"
          disabled={disabled}
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            const problem = validateAvatar(f);
            setError(problem);
            if (!problem) onChange(f);
          }}
        />
      </label>
      {file ? (
        <button
          type="button"
          onClick={() => onChange(null)}
          disabled={disabled}
          className="rounded-full px-3 py-1 text-xs font-semibold text-primary active:bg-accent/40"
        >
          Remove new photo
        </button>
      ) : (
        <p className="text-xs text-muted">Foto de perfil (opcional, máx. 2 MB)</p>
      )}
      {error && <p className="text-xs text-red-700">{error}</p>}
    </div>
  );
}

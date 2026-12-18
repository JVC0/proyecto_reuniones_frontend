import { useState } from 'react';
import { UserIcon } from '../ui/Icons';

interface AvatarProps {
  url?: string | null;
  name?: string;
  size?: number;
  className?: string;
}

export default function Avatar({ url, name, size = 40, className = '' }: AvatarProps) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const showImage = url && failedUrl !== url;

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-light text-primary ring-2 ring-accent ${className}`}
      style={{ width: size, height: size }}
    >
      {showImage ? (
        <img
          src={url}
          alt={name ? `Foto de perfil de ${name}` : 'Foto de perfil'}
          className="size-full object-cover"
          onError={() => setFailedUrl(url)}
        />
      ) : (
        <UserIcon size={Math.round(size * 0.55)} />
      )}
    </span>
  );
}

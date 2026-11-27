import { useState } from 'react';
import Spinner from './Spinner';
import { signInWithGoogle } from '../lib/supabase';

interface GoogleSectionProps {
  notify: (text: string) => void;
  disabled?: boolean;
  label?: string;
}

export default function GoogleSection({
  notify,
  disabled = false,
  label = 'Continue with Google',
}: GoogleSectionProps) {
  const [loading, setLoading] = useState(false);

  async function handleClick() {
    setLoading(true);
    try {
      const { error } = await signInWithGoogle();
      if (error) {
        notify(error.message);
        setLoading(false);
      }
    } catch {
      notify('Google sign-in failed. Please try again.');
      setLoading(false);
    }
  }

  return (
    <div className="mt-5">
      <div className="flex items-center">
        <div className="h-px flex-1 bg-primary/40" />
        <span className="px-3 text-dark">or</span>
        <div className="h-px flex-1 bg-primary/40" />
      </div>
      <button
        type="button"
        onClick={handleClick}
        disabled={disabled || loading}
        className="mt-5 flex h-13 w-full items-center justify-center rounded-[14px] border-[1.5px] border-primary bg-background text-base font-semibold text-dark transition active:scale-[0.99] disabled:opacity-60"
      >
        {loading ? (
          <Spinner className="text-primary" />
        ) : (
          <>
            <span className="mr-3 flex size-6.5 items-center justify-center rounded-full bg-primary text-[15px] font-bold text-on-primary">
              G
            </span>
            {label}
          </>
        )}
      </button>
    </div>
  );
}

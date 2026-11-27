import type { ReactNode } from 'react';
import Spinner from './Spinner';

interface SubmitButtonProps {
  children: ReactNode;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

export default function SubmitButton({
  children,
  loading = false,
  disabled = false,
  className = '',
}: SubmitButtonProps) {
  return (
    <button
      type="submit"
      disabled={loading || disabled}
      className={`flex h-13 w-full items-center justify-center rounded-[14px] bg-primary text-[17px] font-semibold text-on-primary transition active:scale-[0.99] disabled:bg-primary/60 ${className}`}
    >
      {loading ? <Spinner /> : children}
    </button>
  );
}

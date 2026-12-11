interface SpinnerProps {
  className?: string;
}

export default function Spinner({ className = 'text-on-primary' }: SpinnerProps) {
  return (
    <span
      role="status"
      aria-label="Cargando"
      className={`inline-block size-5.5 animate-spin rounded-full border-[2.5px] border-current border-t-transparent ${className}`}
    />
  );
}

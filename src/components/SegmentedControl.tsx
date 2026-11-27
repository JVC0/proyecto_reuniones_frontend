interface SegmentedControlProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string; disabled?: boolean; title?: string }[];
  disabled?: boolean;
  label: string;
}

export default function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  disabled = false,
  label,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="flex rounded-[14px] border border-accent bg-background p-1"
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled || opt.disabled}
            title={opt.title}
            onClick={() => onChange(opt.value)}
            className={`h-10 flex-1 rounded-[10px] text-sm font-semibold transition disabled:opacity-60 ${
              active ? 'bg-primary text-on-primary shadow-sm' : 'text-dark active:bg-accent/40'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

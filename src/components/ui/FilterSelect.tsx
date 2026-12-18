import Select from './Select';

interface FilterSelectProps<T extends string> {
  label: string;
  value: T;
  defaultValue: T;
  options: Record<T, string>;
  onChange: (value: T) => void;
}

export default function FilterSelect<T extends string>({
  label,
  value,
  defaultValue,
  options,
  onChange,
}: FilterSelectProps<T>) {
  const entries = Object.entries(options) as [T, string][];
  const active = value !== defaultValue;

  return (
    <Select
      aria-label={label}
      value={value}
      options={entries.map(([v, text]) => ({ value: v, label: text }))}
      onChange={onChange}
      wrapperClass="min-w-0 flex-1 sm:flex-none"
      className={`h-11 rounded-lg border px-3 text-sm text-dark sm:w-auto ${
        active ? 'border-2 border-primary bg-light font-semibold' : 'border-accent bg-background'
      }`}
    />
  );
}

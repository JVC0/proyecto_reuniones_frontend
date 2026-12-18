import { SearchIcon } from './Icons';

interface SearchInputProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
  inputClassName: string;
}

export default function SearchInput({
  label,
  value,
  onChange,
  placeholder,
  className = '',
  inputClassName,
}: SearchInputProps) {
  return (
    <label className={`relative ${className}`}>
      <span className="sr-only">{label}</span>
      <SearchIcon
        size={18}
        className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-primary"
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className={`h-11 w-full rounded-lg border border-accent pl-10 pr-3 text-base text-dark outline-hidden placeholder:text-muted focus:border-2 focus:border-primary ${inputClassName}`}
      />
    </label>
  );
}

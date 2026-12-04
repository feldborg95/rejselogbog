import { useState } from 'react';

interface Props {
  value: number | null;
  /** Udelades for en ren visning */
  onChange?: (value: number | null) => void;
  size?: 'small' | 'normal';
}

export default function StarRating({ value, onChange, size = 'normal' }: Props) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;

  if (!onChange) {
    if (!value) return null;
    return (
      <span className={`stars stars--${size}`} aria-label={`${value} ud af 5 stjerner`} title={`${value}/5`}>
        {'★'.repeat(value)}
        <span className="stars__off">{'★'.repeat(5 - value)}</span>
      </span>
    );
  }

  return (
    <span className={`stars stars--input stars--${size}`} role="radiogroup" onMouseLeave={() => setHover(null)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={value === n}
          aria-label={`${n} ${n === 1 ? 'stjerne' : 'stjerner'}`}
          className={n <= shown ? 'on' : ''}
          onMouseEnter={() => setHover(n)}
          // Klik på den valgte stjerne igen fjerner bedømmelsen
          onClick={() => onChange(value === n ? null : n)}
        >
          ★
        </button>
      ))}
    </span>
  );
}

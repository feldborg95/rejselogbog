import { t } from '../i18n';
// Dekorativ illustration til forsiden: en klode med en rejserute, pins og to "fotos".
export default function HeroIllustration() {
  return (
    <svg className="hero-art" viewBox="0 0 520 440" role="img" aria-label={t("Illustration: en klode med en rejserute, pins og feriebilleder")}>
      <defs>
        <radialGradient id="globe" cx="38%" cy="32%" r="75%">
          <stop offset="0" stopColor="#5eead4" />
          <stop offset="0.55" stopColor="#14b8a6" />
          <stop offset="1" stopColor="#0f766e" />
        </radialGradient>
        <linearGradient id="photoA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fdba74" />
          <stop offset="1" stopColor="#f97316" />
        </linearGradient>
        <linearGradient id="photoB" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#93c5fd" />
          <stop offset="1" stopColor="#6366f1" />
        </linearGradient>
        <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="8" stdDeviation="10" floodOpacity="0.18" />
        </filter>
      </defs>

      {/* Klode */}
      <circle cx="250" cy="225" r="165" fill="url(#globe)" filter="url(#shadow)" />
      <g fill="none" stroke="#ccfbf1" strokeOpacity="0.45" strokeWidth="1.5">
        <ellipse cx="250" cy="225" rx="165" ry="55" />
        <ellipse cx="250" cy="225" rx="165" ry="115" />
        <ellipse cx="250" cy="225" rx="60" ry="165" />
        <ellipse cx="250" cy="225" rx="118" ry="165" />
        <line x1="85" y1="225" x2="415" y2="225" />
        <line x1="250" y1="60" x2="250" y2="390" />
      </g>
      {/* Kontinenter (stiliserede) */}
      <g fill="#0b5c56" opacity="0.55">
        <path d="M168 140c22-14 52-10 66 6 10 12-2 26 8 38 10 13 2 30-16 32-20 2-30-14-46-16-18-2-30-14-28-30 2-14 6-22 16-30z" />
        <path d="M282 118c24-6 54 4 62 22 7 16-8 26-2 40 6 15 24 22 18 38-6 15-28 14-40 6-14-9-12-26-26-34-14-8-30-14-30-32 0-18 4-34 18-40z" />
        <path d="M228 262c18-6 38 2 42 18 4 18-8 30-6 48 2 16-12 28-26 22-14-6-12-24-20-36-8-12-22-18-20-32 2-12 14-16 30-20z" />
        <path d="M330 270c14-4 30 4 32 16 2 13-10 20-22 20-14 0-22-8-22-18 0-8 4-15 12-18z" />
      </g>

      {/* Rejserute */}
      <path
        className="hero-art__route"
        d="M118 300 C 160 180, 230 130, 300 160 S 400 250, 430 150"
        fill="none"
        stroke="#fff"
        strokeWidth="3.5"
        strokeLinecap="round"
        strokeDasharray="2 10"
      />

      {/* Pins */}
      {(
        [
          [118, 300, '#f97316'],
          [300, 160, '#f97316'],
          [430, 150, '#7c3aed'],
        ] as [number, number, string][]
      ).map(([x, y, c], i) => (
        <g key={i} transform={`translate(${x - 14} ${y - 36})`} className="hero-art__pin" style={{ animationDelay: `${i * 0.25}s` }}>
          <path d="M14 0C6.3 0 0 6 0 13.6 0 23.7 14 37 14 37s14-13.3 14-23.4C28 6 21.7 0 14 0z" fill={c} stroke="#fff" strokeWidth="2.5" />
          <circle cx="14" cy="13.5" r="5" fill="#fff" />
        </g>
      ))}

      {/* Fotos */}
      <g transform="translate(18 40) rotate(-8)" filter="url(#shadow)">
        <rect width="132" height="118" rx="8" fill="#fff" />
        <rect x="9" y="9" width="114" height="80" rx="4" fill="url(#photoA)" />
        <circle cx="96" cy="32" r="12" fill="#fef3c7" />
        <path d="M9 89 L48 52 L72 74 L92 58 L123 86 V89 Z" fill="#9a3412" opacity="0.7" />
        <rect x="18" y="98" width="70" height="7" rx="3.5" fill="#e7e5df" />
      </g>
      <g transform="translate(372 286) rotate(7)" filter="url(#shadow)">
        <rect width="126" height="112" rx="8" fill="#fff" />
        <rect x="9" y="9" width="108" height="76" rx="4" fill="url(#photoB)" />
        <path d="M9 85 L40 60 L62 78 L85 50 L117 80 V85 Z" fill="#312e81" opacity="0.55" />
        <circle cx="34" cy="30" r="9" fill="#fff" opacity="0.85" />
        <rect x="18" y="93" width="58" height="7" rx="3.5" fill="#e7e5df" />
      </g>

      {/* Lille stat-kort */}
      <g transform="translate(318 40)" filter="url(#shadow)">
        <rect width="178" height="64" rx="14" fill="#fff" />
        <text x="18" y="38" fontSize="26" fontWeight="800" fill="#0f766e" fontFamily="Inter Variable, system-ui, sans-serif">
          23
        </text>
        <text x="58" y="30" fontSize="12" fill="#5b6667" fontFamily="Inter Variable, system-ui, sans-serif">
          {t("lande")}
        </text>
        <text x="58" y="46" fontSize="12" fill="#5b6667" fontFamily="Inter Variable, system-ui, sans-serif">
          {t("11,8 % af verden")}
        </text>
      </g>
    </svg>
  );
}

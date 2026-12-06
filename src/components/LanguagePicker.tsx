import { Languages } from 'lucide-react';
import { LANGS, lang, setLang, t, type Lang } from '../i18n';

/** Lille sprogvælger (bruges på forsiden) */
export function LanguageSelect() {
  return (
    <label className="lang-select">
      <Languages size={16} aria-hidden="true" />
      <span className="sr-only">{t('Sprog')}</span>
      <select value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        {LANGS.map((l) => (
          <option key={l.code} value={l.code}>
            {l.name}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Segmenteret sprogvalg (bruges på profilen) */
export function LanguageSegmented() {
  return (
    <div className="segmented" role="radiogroup" aria-label={t('Sprog')}>
      {LANGS.map((l) => (
        <button
          key={l.code}
          role="radio"
          lang={l.code}
          aria-checked={lang === l.code}
          className={lang === l.code ? 'on' : ''}
          onClick={() => lang !== l.code && setLang(l.code)}
        >
          {l.name}
        </button>
      ))}
    </div>
  );
}

import { useState } from 'react';
import { PRESET_TAGS, tagLabel } from '../lib/travel';
import { t } from '../i18n';

interface Props {
  value: string[];
  onChange: (tags: string[]) => void;
}

export default function TagPicker({ value, onChange }: Props) {
  const [custom, setCustom] = useState('');
  const has = (t: string) => value.some((v) => v.toLowerCase() === t.toLowerCase());
  const toggle = (t: string) => onChange(has(t) ? value.filter((v) => v.toLowerCase() !== t.toLowerCase()) : [...value, t]);

  function addCustom() {
    const t = custom.trim().slice(0, 30);
    if (t && !has(t) && value.length < 20) onChange([...value, t]);
    setCustom('');
  }

  // Egne mærker (som ikke er blandt forslagene) vises også som chips
  const extra = value.filter((v) => !PRESET_TAGS.some((p) => p.tag.toLowerCase() === v.toLowerCase()));

  return (
    <div className="tag-picker">
      <div className="chips">
        {[...PRESET_TAGS.map((p) => p.tag), ...extra].map((t) => (
          <button key={t} type="button" className={`chip${has(t) ? ' chip--on' : ''}`} onClick={() => toggle(t)}>
            {tagLabel(t)}
          </button>
        ))}
      </div>
      <div className="tag-picker__custom">
        <input
          placeholder={t("Eget mærke…")}
          value={custom}
          maxLength={30}
          onChange={(e) => setCustom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addCustom();
            }
          }}
        />
        <button type="button" className="btn" onClick={addCustom} disabled={!custom.trim()}>
          {t("Tilføj")}
        </button>
      </div>
    </div>
  );
}

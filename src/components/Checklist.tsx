// Tjekliste til en planlagt rejse: pas, billetter, oplader …
import { useEffect, useState, type FormEvent } from 'react';
import { ListChecks, Plus, X } from 'lucide-react';
import { addChecklistItems, deleteChecklistItem, errorMessage, listChecklist, setChecklistDone } from '../lib/api';
import type { ChecklistItem } from '../lib/types';
import { t } from '../i18n';

/** Forslag til en standardliste */
export function defaultChecklist(): string[] {
  return [
    t('Pas / ID-kort'),
    t('Billetter og bookinger'),
    t('Rejseforsikring'),
    t('Betalingskort og lidt kontanter'),
    t('Opladere og stikadapter'),
    t('Medicin'),
    t('Solcreme og solbriller'),
    t('Download kort til offline brug'),
  ];
}

export default function Checklist({ placeId }: { placeId: string }) {
  const [items, setItems] = useState<ChecklistItem[] | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    listChecklist(placeId)
      .then((list) => alive && setItems(list))
      .catch((err) => alive && setError(errorMessage(err)));
    return () => {
      alive = false;
    };
  }, [placeId]);

  async function add(texts: string[]) {
    setError(null);
    try {
      const created = await addChecklistItems(placeId, texts, items?.length ?? 0);
      setItems((list) => [...(list ?? []), ...created]);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    setText('');
    await add([value]);
  }

  async function toggle(item: ChecklistItem) {
    setItems((list) => (list ?? []).map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)));
    try {
      await setChecklistDone(item.id, !item.done);
    } catch (err) {
      setItems((list) => (list ?? []).map((i) => (i.id === item.id ? item : i)));
      setError(errorMessage(err));
    }
  }

  async function remove(item: ChecklistItem) {
    setItems((list) => (list ?? []).filter((i) => i.id !== item.id));
    try {
      await deleteChecklistItem(item.id);
    } catch (err) {
      setItems((list) => [...(list ?? []), item]);
      setError(errorMessage(err));
    }
  }

  if (items === null && !error) return null;
  const done = (items ?? []).filter((i) => i.done).length;

  return (
    <section className="card checklist" aria-labelledby="checklist-title">
      <h2 className="checklist__title" id="checklist-title">
        <ListChecks size={20} aria-hidden="true" /> {t('Tjekliste')}
        {items && items.length > 0 && (
          <span className="muted small">
            {t('{0} af {1} klar', { 0: done, 1: items.length })}
          </span>
        )}
      </h2>
      {items && items.length > 0 && (
        <div className="progress" aria-hidden="true">
          <div className="progress__bar" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}
      {error && <p className="alert alert--error">{error}</p>}

      <ul className="checklist__items">
        {(items ?? []).map((item) => (
          <li key={item.id} className={item.done ? 'is-done' : ''}>
            <label>
              <input type="checkbox" checked={item.done} onChange={() => toggle(item)} />
              <span>{item.text}</span>
            </label>
            <button className="icon-btn icon-btn--small" onClick={() => remove(item)} aria-label={t('Fjern "{0}"', { 0: item.text })}>
              <X size={14} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>

      <form className="checklist__add" onSubmit={submit}>
        <input
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          placeholder={t('Tilføj et punkt…')}
          aria-label={t('Nyt punkt på tjeklisten')}
        />
        <button className="btn btn--small" disabled={!text.trim()}>
          <Plus size={15} aria-hidden="true" /> {t('Tilføj')}
        </button>
      </form>
      {items && items.length === 0 && (
        <button className="link small" onClick={() => add(defaultChecklist())}>
          {t('Brug en standardliste til at komme i gang')}
        </button>
      )}
    </section>
  );
}

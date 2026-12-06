// Dagbog for ét sted: en kort tekst for hver dag, med dagens billeder ved siden af.
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, Pencil, Plus, Trash2 } from 'lucide-react';
import { createJournalEntry, deleteJournalEntry, errorMessage, listJournal, updateJournalEntry } from '../lib/api';
import { formatDay } from '../lib/format';
import { dayNumber, journalDays, localDay } from '../lib/journal';
import { toast } from '../lib/toast';
import type { JournalEntry, PhotoWithUrl, Place } from '../lib/types';
import { t } from '../i18n';

interface Props {
  place: Place;
  photos: PhotoWithUrl[];
}

export default function Journal({ place, photos }: Props) {
  const [entries, setEntries] = useState<JournalEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Dagen, der skrives om lige nu ('' = ny dag med datovælger) */
  const [composing, setComposing] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      listJournal([place.id])
        .then((e) => alive && setEntries(e))
        .catch((err) => alive && setError(errorMessage(err)));
    void load();
    // Hent igen, når indlæg skrevet uden net er sendt (de får så deres rigtige id)
    window.addEventListener('rejselogbog:synced', load);
    return () => {
      alive = false;
      window.removeEventListener('rejselogbog:synced', load);
    };
  }, [place.id]);

  const photosByDay = useMemo(() => {
    const map = new Map<string, PhotoWithUrl[]>();
    for (const p of photos) {
      if (!p.taken_at) continue;
      const d = localDay(p.taken_at);
      map.set(d, [...(map.get(d) ?? []), p]);
    }
    return map;
  }, [photos]);

  const days = useMemo(
    () => journalDays(place.visited_from, place.visited_to, (entries ?? []).map((e) => e.entry_date), [...photosByDay.keys()]),
    [place.visited_from, place.visited_to, entries, photosByDay],
  );

  if (entries === null && !error) return null;

  async function add(date: string, body: string) {
    const entry = await createJournalEntry(place.id, date, body);
    setEntries((list) => [...(list ?? []), entry].sort((a, b) => a.entry_date.localeCompare(b.entry_date)));
    setComposing(null);
    toast(t('Dagbogen er gemt'));
  }

  async function save(entry: JournalEntry, body: string) {
    const updated = await updateJournalEntry(entry.id, { body });
    setEntries((list) => (list ?? []).map((e) => (e.id === entry.id ? updated : e)));
    setEditing(null);
    toast(t('Dagbogen er gemt'));
  }

  async function remove(entry: JournalEntry) {
    if (!confirm(t('Slet indlægget fra {0}?', { 0: formatDay(entry.entry_date) }))) return;
    try {
      await deleteJournalEntry(entry.id);
      setEntries((list) => (list ?? []).filter((e) => e.id !== entry.id));
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  const written = entries?.length ?? 0;

  return (
    <section className="journal" aria-labelledby="journal-title">
      <h2 className="section-title" id="journal-title">
        <BookOpen size={20} aria-hidden="true" /> {t('Dagbog')} {written > 0 && <span className="muted">({written})</span>}
      </h2>
      {error && <p className="alert alert--error">{error}</p>}
      {days.length === 0 && composing === null && (
        <p className="muted small">{t('Skriv et par linjer om hver dag – hvad I lavede, spiste og grinede af.')}</p>
      )}

      <ol className="journal__days">
        {days.map((day) => {
          const dayEntries = (entries ?? []).filter((e) => e.entry_date === day);
          const pics = photosByDay.get(day) ?? [];
          const n = dayNumber(place.visited_from, day, place.visited_to ?? place.visited_from);
          return (
            <li key={day} className={`journal__day${dayEntries.length ? '' : ' journal__day--empty'}`}>
              <div className="journal__date">
                {n && <span className="journal__num">{t('Dag {0}', { 0: n })}</span>}
                <strong>{formatDay(day)}</strong>
              </div>
              <div className="journal__body">
                {dayEntries.map((e) =>
                  editing === e.id ? (
                    <EntryForm key={e.id} initial={e.body} onSubmit={(body) => save(e, body)} onCancel={() => setEditing(null)} />
                  ) : (
                    <div key={e.id} className="journal__entry">
                      <p>{e.body}</p>
                      <span className="journal__tools">
                        <button className="icon-btn icon-btn--small" onClick={() => setEditing(e.id)} aria-label={t('Redigér indlægget')}>
                          <Pencil size={14} aria-hidden="true" />
                        </button>
                        <button className="icon-btn icon-btn--small" onClick={() => remove(e)} aria-label={t('Slet indlægget')}>
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </span>
                    </div>
                  ),
                )}
                {pics.length > 0 && (
                  <div className="journal__photos">
                    {pics.slice(0, 6).map((p) => (
                      <img key={p.id} crossOrigin="anonymous" src={p.thumb_url} alt={p.caption ?? ''} loading="lazy" />
                    ))}
                    {pics.length > 6 && <span className="journal__more">+{pics.length - 6}</span>}
                  </div>
                )}
                {composing === day ? (
                  <EntryForm onSubmit={(body) => add(day, body)} onCancel={() => setComposing(null)} />
                ) : (
                  dayEntries.length === 0 && (
                    <button className="link journal__write" onClick={() => setComposing(day)}>
                      <Pencil size={14} aria-hidden="true" /> {t('Skriv om dagen')}
                    </button>
                  )
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {composing === '' ? (
        <EntryForm withDate defaultDate={place.visited_from ?? undefined} onSubmit={(body, date) => add(date!, body)} onCancel={() => setComposing(null)} />
      ) : (
        <button className="btn btn--small" onClick={() => setComposing('')}>
          <Plus size={15} aria-hidden="true" /> {days.length ? t('Skriv om en anden dag') : t('Skriv i dagbogen')}
        </button>
      )}
    </section>
  );
}

function EntryForm({
  initial = '',
  withDate,
  defaultDate,
  onSubmit,
  onCancel,
}: {
  initial?: string;
  withDate?: boolean;
  defaultDate?: string;
  onSubmit: (body: string, date?: string) => Promise<void>;
  onCancel: () => void;
}) {
  const [body, setBody] = useState(initial);
  const [date, setDate] = useState(defaultDate ?? new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await onSubmit(body.trim(), date);
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  }

  return (
    <form className="journal__form" onSubmit={submit}>
      {withDate && (
        <label>
          {t('Dato')}
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      )}
      <label className="sr-only" htmlFor={`journal-${withDate ? 'new' : 'day'}`}>
        {t('Hvad skete der i dag?')}
      </label>
      <textarea
        id={`journal-${withDate ? 'new' : 'day'}`}
        rows={4}
        maxLength={10000}
        autoFocus
        placeholder={t('Hvad skete der i dag?')}
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      {error && <p className="alert alert--error">{error}</p>}
      <div className="form__actions">
        <button type="button" className="btn btn--small" onClick={onCancel} disabled={busy}>
          {t('Annuller')}
        </button>
        <button className="btn btn--primary btn--small" disabled={busy || !body.trim()}>
          {busy ? t('Gemmer…') : t('Gem')}
        </button>
      </div>
    </form>
  );
}

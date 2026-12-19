import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { t } from '../i18n';
import { listCaptions, listJournal, listPlaces, listTrips, type CaptionHit } from '../lib/api';
import { flagEmoji } from '../lib/geocode';
import { formatDay, formatPeriod } from '../lib/format';
import { tagLabel } from '../lib/travel';
import { highlight, search, type SearchItem, type SearchResult } from '../lib/search';
import type { JournalEntry, PlaceSummary, Trip } from '../lib/types';

/** Sider, man kan hoppe til */
function pages(): SearchItem[] {
  const p = (id: string, icon: string, title: string, to: string, extra = ''): SearchItem => ({
    kind: 'page',
    id,
    icon,
    title,
    to,
    fields: [
      { text: title, weight: 3 },
      { text: extra, weight: 1 },
    ],
  });
  return [
    p('map', '🗺️', t('Kort'), '/', t('verdenskort pins')),
    p('trips', '🧳', t('Rejser'), '/rejser'),
    p('timeline', '📖', t('Tidslinje'), '/tidslinje', t('dagbog')),
    p('stats', '📊', t('Statistik'), '/statistik', t('tal lande km')),
    p('calendar', '🗓️', t('Rejsekalender'), '/statistik#kalender', t('dage væk måneder')),
    p('next', '🧭', t('Hvor nu?'), '/statistik#hvor-nu', t('inspiration forslag næste rejse')),
    p('badges', '🏅', t('Milepæle'), '/statistik#milepaele', t('badges præstationer')),
    p('year', '✨', t('Dit rejseår'), '/rejsear', t('årsoverblik')),
    p('import', '📷', t('Importér billeder'), '/importer', t('upload')),
    p('google', '🕘', t('Google Maps-historik'), '/importer?kilde=google', t('importér tidslinje')),
    p('profile', '👤', t('Profil'), '/profil', t('verdensdele milepæle')),
    p('settings', '⚙️', t('Indstillinger'), '/profil/indstillinger', t('konto tema sprog privatliv')),
    p('data', '📦', t('Dine data'), '/profil/indstillinger#data', t('eksport backup gendan download')),
    p('privacy', '🔒', t('Privatliv'), '/privatliv'),
  ];
}

function placeItems(places: PlaceSummary[]): SearchItem[] {
  return places.map((p) => ({
    kind: 'place',
    id: p.id,
    icon: p.status === 'wishlist' ? '⭐' : flagEmoji(p.country_code),
    title: p.name,
    subtitle: [p.country, formatPeriod(p.visited_from, p.visited_to), p.status === 'wishlist' ? t('Ønskeliste') : ''].filter(Boolean).join(' · '),
    to: `/sted/${p.id}`,
    fields: [
      { text: p.name, weight: 3 },
      { text: p.country, weight: 2 },
      { text: p.tags.map(tagLabel).join(' '), weight: 1.5 },
      { text: p.visited_from?.slice(0, 4), weight: 1 },
      { text: p.notes, weight: 0.6 },
    ],
  }));
}

function tripItems(trips: Trip[]): SearchItem[] {
  return trips.map((tr) => ({
    kind: 'trip',
    id: tr.id,
    icon: '🧳',
    title: tr.name,
    subtitle: tr.description ?? undefined,
    to: `/rejser/${tr.id}`,
    fields: [
      { text: tr.name, weight: 3 },
      { text: tr.description, weight: 0.8 },
    ],
  }));
}

const GROUPS: { kind: SearchResult['kind']; label: () => string }[] = [
  { kind: 'place', label: () => t('Steder') },
  { kind: 'trip', label: () => t('Rejser') },
  { kind: 'journal', label: () => t('Dagbog') },
  { kind: 'photo', label: () => t('Billeder') },
  { kind: 'page', label: () => t('Gå til') },
];

function Marked({ text, query }: { text: string; query: string }) {
  return (
    <>
      {highlight(text, query).map((part, i) => (part.match ? <mark key={i}>{part.text}</mark> : <span key={i}>{part.text}</span>))}
    </>
  );
}

export default function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState('');
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [captions, setCaptions] = useState<CaptionHit[]>([]);
  const [journal, setJournal] = useState<JournalEntry[]>([]);
  const [active, setActive] = useState(0);

  useEffect(() => {
    input.current?.focus();
    listPlaces().then(setPlaces).catch(() => undefined);
    listTrips().then(setTrips).catch(() => undefined);
    listCaptions().then(setCaptions).catch(() => undefined);
    listJournal().then(setJournal).catch(() => undefined);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const results: SearchResult[] = useMemo(() => {
    const q = query.trim();
    if (!q) {
      // Uden søgning: de seneste steder og genveje
      const recent = placeItems(places.filter((p) => p.status === 'visited').slice(0, 4)).map((r) => ({ ...r, score: 1 }));
      return [...recent, ...pages().map((r) => ({ ...r, score: 1 }))];
    }
    const photoItems: SearchItem[] = captions.map((c) => ({
      kind: 'photo',
      id: c.id,
      icon: '📷',
      title: c.caption,
      subtitle: `${flagEmoji(c.country_code)} ${c.place_name}`,
      to: `/sted/${c.place_id}`,
      fields: [{ text: c.caption, weight: 2 }],
    }));
    const byId = new Map(places.map((p) => [p.id, p]));
    const journalItems: SearchItem[] = journal.map((e) => {
      const place = byId.get(e.place_id);
      return {
        kind: 'journal',
        id: e.id,
        icon: '📔',
        title: e.body.length > 140 ? `${e.body.slice(0, 140)}…` : e.body,
        subtitle: [place ? `${flagEmoji(place.country_code)} ${place.name}` : '', formatDay(e.entry_date)].filter(Boolean).join(' · '),
        to: `/sted/${e.place_id}`,
        fields: [
          { text: e.body, weight: 1.5 },
          { text: place?.name, weight: 0.5 },
        ],
      };
    });
    return search(q, [...placeItems(places), ...tripItems(trips), ...journalItems, ...photoItems, ...pages()]);
  }, [query, places, trips, captions, journal]);

  // Rækkefølge som vist (grupperet)
  const ordered = useMemo(() => GROUPS.flatMap((g) => results.filter((r) => r.kind === g.kind)), [results]);

  useEffect(() => setActive(0), [query]);
  useEffect(() => {
    list.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  function go(r: SearchResult | undefined) {
    if (!r) return;
    onClose();
    navigate(r.to);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, ordered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(ordered[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  }

  let index = -1;
  return createPortal(
    <div className="palette" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="palette__panel" role="dialog" aria-modal="true" aria-label={t('Søg i alt')}>
        <div className="palette__search">
          <Search size={20} aria-hidden="true" />
          <input
            ref={input}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={onKeyDown}
            placeholder={t('Søg i steder, rejser, noter, billedtekster…')}
            role="combobox"
            aria-expanded="true"
            aria-controls="palette-results"
            aria-activedescendant={ordered[active] ? `palette-${active}` : undefined}
            aria-autocomplete="list"
            aria-label={t('Søg i alt')}
            autoComplete="off"
            spellCheck={false}
          />
          <button className="icon-btn" onClick={onClose} aria-label={t('Luk')}>
            <X size={18} />
          </button>
        </div>
        <ul className="palette__results" id="palette-results" role="listbox" ref={list} aria-label={t('Resultater')}>
          {GROUPS.map((g) => {
            const items = results.filter((r) => r.kind === g.kind);
            if (!items.length) return null;
            return (
              <li key={g.kind} role="presentation">
                <div className="palette__group" role="presentation">
                  {!query.trim() && g.kind === 'place' ? t('Seneste steder') : g.label()}
                </div>
                <ul role="group" aria-label={g.label()}>
                  {items.map((r) => {
                    index++;
                    const i = index;
                    return (
                      <li
                        key={`${r.kind}-${r.id}`}
                        id={`palette-${i}`}
                        data-index={i}
                        role="option"
                        aria-selected={i === active}
                        className={`palette__item${i === active ? ' on' : ''}`}
                        onMouseMove={() => i !== active && setActive(i)}
                        onClick={() => go(r)}
                      >
                        <span className="palette__icon" aria-hidden="true">
                          {r.icon}
                        </span>
                        <span className="palette__text">
                          <strong>
                            <Marked text={r.title} query={query} />
                          </strong>
                          {r.subtitle && <span className="small muted">{r.subtitle}</span>}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </li>
            );
          })}
          {query.trim() && ordered.length === 0 && (
            <li className="palette__empty" role="presentation">
              {t('Ingen resultater for "{0}"', { 0: query.trim() })}
            </li>
          )}
        </ul>
        <div className="palette__foot small muted" aria-hidden="true">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> {t('vælg')}
          </span>
          <span>
            <kbd>Enter</kbd> {t('åbn')}
          </span>
          <span>
            <kbd>Esc</kbd> {t('luk')}
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

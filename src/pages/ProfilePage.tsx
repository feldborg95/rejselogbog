import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { errorMessage, getProfile, listPlaces, updateProfile } from '../lib/api';
import { useUser } from '../lib/auth';
import { flagEmoji } from '../lib/geocode';
import { formatMonth, nights, plural } from '../lib/format';
import { supabase } from '../lib/supabase';
import type { PlaceSummary, Profile } from '../lib/types';

export default function ProfilePage() {
  const user = useUser();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [name, setName] = useState('');
  const [msg, setMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    Promise.all([getProfile(user.id), listPlaces()])
      .then(([p, pl]) => {
        setProfile(p);
        setName(p?.display_name ?? '');
        setPlaces(pl);
      })
      .catch((err) => setMsg({ kind: 'error', text: errorMessage(err) }));
  }, [user.id]);

  const stats = useMemo(() => {
    const byCountry = new Map<string, { name: string; code: string | null; count: number }>();
    for (const p of places) {
      const key = p.country_code ?? p.country ?? '?';
      const entry = byCountry.get(key) ?? { name: p.country ?? 'Ukendt land', code: p.country_code, count: 0 };
      entry.count++;
      byCountry.set(key, entry);
    }
    const dated = places.map((p) => p.visited_from).filter((d): d is string => Boolean(d)).sort();
    return {
      countries: [...byCountry.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'da')),
      photos: places.reduce((n, p) => n + p.photo_count, 0),
      nights: places.reduce((n, p) => n + (nights(p.visited_from, p.visited_to) ?? 0), 0),
      firstTrip: dated[0] ?? null,
    };
  }, [places]);

  async function saveName(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      setProfile(await updateProfile(user.id, { display_name: name.trim() }));
      setMsg({ kind: 'success', text: 'Profilen er gemt.' });
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function resetPassword() {
    if (!user.email) return;
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, { redirectTo: window.location.origin });
    setMsg(
      error
        ? { kind: 'error', text: errorMessage(error) }
        : { kind: 'success', text: `Vi har sendt et link til ${user.email}, så du kan vælge en ny adgangskode.` },
    );
  }

  return (
    <div className="page page--narrow">
      <h1>Hej{profile?.display_name ? `, ${profile.display_name}` : ''} 👋</h1>
      <p className="muted">{user.email}</p>

      <div className="stats stats--large">
        <div>
          <strong>{stats.countries.length}</strong>
          <span>{stats.countries.length === 1 ? 'land' : 'lande'}</span>
        </div>
        <div>
          <strong>{places.length}</strong>
          <span>{places.length === 1 ? 'sted' : 'steder'}</span>
        </div>
        <div>
          <strong>{stats.photos}</strong>
          <span>{stats.photos === 1 ? 'billede' : 'billeder'}</span>
        </div>
        <div>
          <strong>{stats.nights}</strong>
          <span>{stats.nights === 1 ? 'nat' : 'nætter'} ude</span>
        </div>
      </div>
      {stats.firstTrip && <p className="muted small center">Din første registrerede rejse: {formatMonth(stats.firstTrip)}</p>}

      {stats.countries.length > 0 && (
        <section className="card">
          <h2>Lande du har besøgt</h2>
          <ul className="country-list">
            {stats.countries.map((c) => (
              <li key={c.code ?? c.name}>
                <span className="country-list__flag">{flagEmoji(c.code)}</span>
                <span>{c.name}</span>
                <span className="muted small">{plural(c.count, 'sted', 'steder')}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      {places.length === 0 && (
        <p className="card muted">
          Du har ikke tilføjet nogen steder endnu. <Link to="/">Gå til kortet</Link> og sæt din første pin.
        </p>
      )}

      <section className="card">
        <h2>Profil</h2>
        <form className="form" onSubmit={saveName}>
          <label>
            Visningsnavn
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Dit navn" />
          </label>
          <div className="form__actions">
            <button type="button" className="btn" onClick={resetPassword}>
              Skift adgangskode
            </button>
            <button className="btn btn--primary" disabled={busy}>
              {busy ? 'Gemmer…' : 'Gem'}
            </button>
          </div>
        </form>
        {msg && <p className={`alert alert--${msg.kind}`}>{msg.text}</p>}
      </section>

      <button className="btn btn--block" onClick={() => supabase.auth.signOut()}>
        Log ud
      </button>
    </div>
  );
}

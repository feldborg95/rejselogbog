import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from '../lib/toast';
import { Camera, Download, LogOut, Map as MapIcon, Package, Palette, Satellite, Settings, ShieldCheck, Smartphone, UserRound } from 'lucide-react';
import { SectionTitle } from '../components/Title';
import InstallApp from '../components/InstallApp';
import RestoreBackup from '../components/RestoreBackup';
import { Link } from 'react-router-dom';
import Modal from '../components/Modal';
import PrivacyInfo from '../components/PrivacyInfo';
import { createMissingThumbnails, errorMessage, listPlaces } from '../lib/api';
import { useUser } from '../lib/auth';
import { flagEmoji } from '../lib/geocode';
import { formatMonth, nights, plural } from '../lib/format';
import { supabase } from '../lib/supabase';
import { COUNTRIES, countryName } from '../lib/countries';
import { setPrefs, usePrefs, type ThemePref } from '../lib/prefs';
import { saveProfile, saveSettings, useAccount } from '../lib/account';
import { countMyData, deleteMyAccount, downloadBlob, exportMyData, type DataCounts, type ExportProgress } from '../lib/myData';
import type { PlaceSummary, UserSettings } from '../lib/types';

const AVATARS = ['🧭', '🌍', '✈️', '🧳', '🗺️', '🏔️', '🏝️', '⛵', '🚂', '🚐', '🏕️', '🎒', '📸', '🌴', '🗼', '🐢', '🦊', '🐧', '🦜', '🐳', '🌻', '☀️', '🌙', '⭐'];

const SECTIONS = [
  ['profil', 'Profil'],
  ['app', 'App'],
  ['udseende', 'Udseende'],
  ['billeder', 'Billeder'],
  ['privatliv', 'Privatliv'],
  ['data', 'Dine data'],
  ['konto', 'Konto'],
] as const;

type Msg = { kind: 'success' | 'error'; text: string } | null;

/** Kontakt (on/off) med titel og forklaring */
function Toggle({
  checked,
  onChange,
  title,
  children,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  title: string;
  children?: ReactNode;
}) {
  return (
    <label className="toggle">
      <span className="toggle__text">
        <strong>{title}</strong>
        {children && <span className="muted small">{children}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle__switch" aria-hidden="true" />
    </label>
  );
}

export default function ProfilePage() {
  const user = useUser();
  const prefs = usePrefs();
  const { profile, settings, loaded } = useAccount();
  const [places, setPlaces] = useState<PlaceSummary[]>([]);

  // Profilformular
  const [name, setName] = useState('');
  const [home, setHome] = useState('');
  const [profileMsg, setProfileMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<(Msg & { section: string }) | null>(null);

  useEffect(() => {
    listPlaces()
      .then((pl) => setPlaces(pl.filter((x) => x.status === 'visited'))) // ønskelisten tæller ikke med
      .catch(() => setPlaces([]));
  }, []);

  // Udfyld formularen, når profilen er hentet
  useEffect(() => {
    if (!loaded) return;
    setName(profile?.display_name ?? '');
    setHome(profile?.home_country_code ?? '');
  }, [loaded, profile?.display_name, profile?.home_country_code]);

  const homeCode = profile?.home_country_code ?? null;
  const stats = useMemo(() => {
    const byCountry = new Map<string, { name: string; code: string | null; count: number }>();
    for (const p of places) {
      const key = p.country_code ?? p.country ?? '?';
      const entry = byCountry.get(key) ?? { name: p.country ?? 'Ukendt land', code: p.country_code, count: 0 };
      entry.count++;
      byCountry.set(key, entry);
    }
    const countries = [...byCountry.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'da'));
    const dated = places.map((p) => p.visited_from).filter((d): d is string => Boolean(d)).sort();
    return {
      countries,
      countryCount: countries.filter((c) => settings.countHomeCountry || c.code !== homeCode).length,
      photos: places.reduce((n, p) => n + p.photo_count, 0),
      nights: places.reduce((n, p) => n + (nights(p.visited_from, p.visited_to) ?? 0), 0),
      firstTrip: dated[0] ?? null,
    };
  }, [places, settings.countHomeCountry, homeCode]);

  async function submitProfile(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setProfileMsg(null);
    try {
      await saveProfile(user.id, { display_name: name.trim(), home_country_code: home || null });
      toast('Profilen er gemt');
    } catch (err) {
      setProfileMsg({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  async function update(section: string, patch: Partial<UserSettings>) {
    setSettingsMsg(null);
    try {
      await saveSettings(user.id, patch);
      toast('Indstillingen er gemt');
    } catch (err) {
      setSettingsMsg({ section, kind: 'error', text: errorMessage(err) });
    }
  }

  const feedback = (section: string) =>
    settingsMsg?.section === section && (
      <p className={`alert alert--${settingsMsg.kind} small`} role="status">
        {settingsMsg.text}
      </p>
    );

  return (
    <div className="page page--narrow profile">
      <header className="profile-hero">
        <span className="profile-hero__avatar" aria-hidden="true">
          {settings.avatar}
        </span>
        <div>
          <h1>Hej{profile?.display_name ? `, ${profile.display_name}` : ''} 👋</h1>
          <p className="muted">
            {homeCode && (
              <>
                {flagEmoji(homeCode)} Fra {countryName(homeCode)} ·{' '}
              </>
            )}
            {user.email}
          </p>
        </div>
      </header>

      <div className="stats stats--large">
        <div>
          <strong>{stats.countryCount}</strong>
          <span>{stats.countryCount === 1 ? 'land' : 'lande'}</span>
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
                <span>
                  {c.name}
                  {c.code && c.code === homeCode && (
                    <span className="tag">{settings.countHomeCountry ? 'Hjemland' : 'Hjemland · tælles ikke'}</span>
                  )}
                </span>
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

      <nav className="section-nav" aria-label="Indstillinger">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`}>
            {label}
          </a>
        ))}
      </nav>

      {/* ─── Profil ─── */}
      <section className="card settings-section" id="profil">
        <SectionTitle icon={UserRound}>Profil</SectionTitle>
        <form className="form" onSubmit={submitProfile}>
          <label>
            Visningsnavn
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="Dit navn" />
          </label>
          <label>
            Jeg kommer fra
            <div className="input-with-prefix">
              <span>{flagEmoji(home)}</span>
              <select value={home} onChange={(e) => setHome(e.target.value)}>
                <option value="">Vælg land…</option>
                {COUNTRIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </label>
          {profileMsg && <p className={`alert alert--${profileMsg.kind}`}>{profileMsg.text}</p>}
          <div className="form__actions">
            <button className="btn btn--primary" disabled={busy}>
              {busy ? 'Gemmer…' : 'Gem profil'}
            </button>
          </div>
        </form>

        <div className="form__field" style={{ marginTop: '1rem' }}>
          <span className="form__label">Profilbillede</span>
          <span className="muted small">Vælg en emoji – vi gemmer ikke billeder af dig.</span>
          <div className="avatar-grid" role="radiogroup" aria-label="Profilbillede">
            {AVATARS.map((a) => (
              <button
                key={a}
                role="radio"
                aria-checked={settings.avatar === a}
                className={settings.avatar === a ? 'on' : ''}
                onClick={() => update('profil', { avatar: a })}
              >
                {a}
              </button>
            ))}
          </div>
          {feedback('profil')}
        </div>
      </section>

      {/* ─── App ─── */}
      <section className="card settings-section" id="app">
        <SectionTitle icon={Smartphone}>App på telefonen</SectionTitle>
        <InstallApp />
      </section>

      {/* ─── Udseende ─── */}
      <section className="card settings-section" id="udseende">
        <SectionTitle icon={Palette}>Udseende og kort</SectionTitle>
        <p className="muted small">Gælder kun denne enhed og gemmes i din browser.</p>
        <div className="form__field">
          <span className="form__label">Tema</span>
          <div className="segmented" role="radiogroup" aria-label="Tema">
            {(
              [
                ['system', '💻 Som enheden'],
                ['light', '☀️ Lys'],
                ['dark', '🌙 Mørk'],
              ] as [ThemePref, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                role="radio"
                aria-checked={prefs.theme === value}
                className={prefs.theme === value ? 'on' : ''}
                onClick={() => setPrefs({ theme: value })}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="form__field">
          <span className="form__label">Korttype</span>
          <div className="segmented" role="radiogroup" aria-label="Korttype">
            <button role="radio" aria-checked={prefs.base === 'map'} className={prefs.base === 'map' ? 'on' : ''} onClick={() => setPrefs({ base: 'map' })}>
              <MapIcon size={15} aria-hidden="true" /> Kort (OpenStreetMap)
            </button>
            <button
              role="radio"
              aria-checked={prefs.base === 'satellite'}
              className={prefs.base === 'satellite' ? 'on' : ''}
              onClick={() => setPrefs({ base: 'satellite' })}
            >
              <Satellite size={15} aria-hidden="true" /> Satellit (Esri)
            </button>
          </div>
        </div>
        <Toggle checked={prefs.countries} onChange={(v) => setPrefs({ countries: v })} title="Farv besøgte lande på kortet" />
      </section>

      {/* ─── Billeder ─── */}
      <section className="card settings-section" id="billeder">
        <SectionTitle icon={Camera}>Billeder</SectionTitle>
        <div className="form__field">
          <span className="form__label">Kvalitet ved upload</span>
          <div className="segmented" role="radiogroup" aria-label="Billedkvalitet">
            <button
              role="radio"
              aria-checked={settings.photoQuality === 'standard'}
              className={settings.photoQuality === 'standard' ? 'on' : ''}
              onClick={() => update('billeder', { photoQuality: 'standard' })}
            >
              Standard
            </button>
            <button
              role="radio"
              aria-checked={settings.photoQuality === 'high'}
              className={settings.photoQuality === 'high' ? 'on' : ''}
              onClick={() => update('billeder', { photoQuality: 'high' })}
            >
              Høj
            </button>
          </div>
          <span className="muted small">
            Standard: 2048 px, ca. 0,5 MB pr. billede. Høj: 3072 px, ca. 1,2 MB – skarpere, men fylder mere. Gælder nye
            uploads.
          </span>
        </div>
        <Toggle checked={settings.saveTakenAt} onChange={(v) => update('billeder', { saveTakenAt: v })} title="Gem hvornår billeder er taget">
          Bruges til at sortere billeder og foreslå datoer. GPS-position gemmes aldrig.
        </Toggle>
        {feedback('billeder')}
        <ThumbnailTool />
      </section>

      {/* ─── Privatliv ─── */}
      <section className="card settings-section" id="privatliv">
        <SectionTitle icon={ShieldCheck}>Privatliv</SectionTitle>
        <Toggle checked={settings.lookupNames} onChange={(v) => update('privatliv', { lookupNames: v })} title="Find stednavne automatisk">
          Når du klikker på kortet eller importerer billeder, slås stedets navn op hos OpenStreetMap ud fra koordinaterne.
          Slår du det fra, sendes ingen koordinater – så skriver du selv navnet. Søgefeltet virker stadig.
        </Toggle>
        <Toggle
          checked={settings.countHomeCountry}
          onChange={(v) => update('privatliv', { countHomeCountry: v })}
          title="Tæl mit hjemland med i statistikken"
        >
          {homeCode
            ? `Slår du det fra, tæller ${countryName(homeCode)} ikke med i antal lande og % af verden.`
            : 'Vælg først dit hjemland under Profil.'}
        </Toggle>
        {feedback('privatliv')}
        <details className="privacy-details">
          <summary>Sådan behandles dine data</summary>
          <PrivacyInfo />
        </details>
      </section>

      {/* ─── Dine data ─── */}
      <section className="card settings-section" id="data">
        <SectionTitle icon={Package}>Dine data</SectionTitle>
        <DataSection userId={user.id} />
      </section>

      {/* ─── Konto ─── */}
      <section className="card settings-section" id="konto">
        <SectionTitle icon={Settings}>Konto</SectionTitle>
        <AccountSection email={user.email ?? ''} userId={user.id} />
      </section>
    </div>
  );
}

// ─── Miniaturer til ældre billeder ───────────────────────────────────────
function ThumbnailTool() {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [msg, setMsg] = useState<Msg>(null);

  async function run() {
    setMsg(null);
    setProgress({ done: 0, total: 0 });
    try {
      const n = await createMissingThumbnails((done, total) => setProgress({ done, total }));
      setMsg({
        kind: 'success',
        text: n ? `${plural(n, 'miniature', 'miniaturer')} er lavet. Oversigterne loader nu hurtigere.` : 'Alle dine billeder har allerede miniaturer 👍',
      });
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="form__field">
      <span className="form__label">Hurtigere oversigter</span>
      <span className="muted small">
        Nye billeder får automatisk en lille miniature, så gallerier og kort loader hurtigt. Billeder uploadet før den
        funktion fandtes, kan få en her.
      </span>
      {progress ? (
        <div className="import-progress">
          <strong>{progress.total ? `Laver miniaturer… ${progress.done} af ${progress.total}` : 'Finder billeder uden miniature…'}</strong>
          <div className="progress progress--world">
            <div className="progress__bar" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </div>
        </div>
      ) : (
        <div>
          <button className="btn" onClick={run}>
            Lav miniaturer til ældre billeder
          </button>
        </div>
      )}
      {msg && <p className={`alert alert--${msg.kind} small`}>{msg.text}</p>}
    </div>
  );
}

// ─── Dine data: overblik og eksport ──────────────────────────────────────
function DataSection({ userId }: { userId: string }) {
  const [counts, setCounts] = useState<DataCounts | null>(null);
  const [progress, setProgress] = useState<ExportProgress | null>(null);
  const [msg, setMsg] = useState<Msg>(null);

  const refreshCounts = useCallback(() => {
    countMyData()
      .then(setCounts)
      .catch(() => setCounts(null));
  }, []);
  useEffect(refreshCounts, [refreshCounts]);

  async function run(withPhotos: boolean) {
    setMsg(null);
    try {
      const { blob, filename } = await exportMyData(withPhotos, setProgress);
      downloadBlob(blob, filename);
      const size =
        blob.size < 1024 * 1024
          ? `${Math.max(1, Math.round(blob.size / 1024))} KB`
          : `${(blob.size / 1024 / 1024).toLocaleString('da-DK', { maximumFractionDigits: 1 })} MB`;
      setMsg({ kind: 'success', text: `${filename} er hentet (${size}).` });
      toast('Dine data er hentet');
    } catch (err) {
      setMsg({ kind: 'error', text: `Eksporten fejlede: ${errorMessage(err)}` });
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <p>Alt, du har lagt i Rejselogbog, er dit. Du kan når som helst hente det hele med hjem – i åbne formater, der virker uden appen.</p>
      {counts && (
        <ul className="data-counts">
          <li>
            <strong>{counts.places}</strong> besøgte steder
          </li>
          <li>
            <strong>{counts.wishes}</strong> ønsker
          </li>
          <li>
            <strong>{counts.trips}</strong> rejser
          </li>
          <li>
            <strong>{counts.photos}</strong> billeder
          </li>
        </ul>
      )}
      {progress ? (
        <div className="import-progress">
          <strong>
            {progress.label} {progress.total > 1 && `${progress.done} af ${progress.total}`}
          </strong>
          <div className="progress progress--world">
            <div className="progress__bar" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </div>
        </div>
      ) : (
        <div className="data-actions">
          <button className="btn btn--primary" onClick={() => run(true)}>
            <Download size={16} aria-hidden="true" /> Download alt (med billeder)
          </button>
          <button className="btn" onClick={() => run(false)}>
            <Download size={16} aria-hidden="true" /> Kun data (uden billeder)
          </button>
        </div>
      )}
      <p className="muted small">
        Du får en ZIP-fil med <code>data.json</code> (alt samlet), <code>steder.csv</code> (regneark),{' '}
        <code>steder.geojson</code> (til kortprogrammer som Google Earth) og dine billeder i en mappe pr. sted.
      </p>
      <div className="form__field">
        <span className="form__label">Gendan</span>
        <span className="muted small">
          Læg en backup ind igen – fx på en ny konto. Steder, du allerede har, springes over, så intet bliver dobbelt.
        </span>
        <RestoreBackup userId={userId} onDone={refreshCounts} />
      </div>
      {msg && <p className={`alert alert--${msg.kind}`}>{msg.text}</p>}
    </>
  );
}

// ─── Konto: e-mail, adgangskode, log ud, slet ────────────────────────────
function AccountSection({ email, userId }: { email: string; userId: string }) {
  const [newEmail, setNewEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const closeDelete = useCallback(() => setDeleting(false), []);

  async function changeEmail(e: FormEvent) {
    e.preventDefault();
    setBusy('email');
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ email: newEmail.trim() }, { emailRedirectTo: window.location.origin });
    setBusy(null);
    if (error) setMsg({ kind: 'error', text: errorMessage(error) });
    else {
      setMsg({ kind: 'success', text: `Bekræft skiftet via linket, vi har sendt til ${newEmail.trim()} (og evt. ${email}).` });
      setNewEmail('');
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (pw !== pw2) {
      setMsg({ kind: 'error', text: 'De to adgangskoder er ikke ens.' });
      return;
    }
    setBusy('pw');
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(null);
    if (error) setMsg({ kind: 'error', text: errorMessage(error) });
    else {
      setMsg({ kind: 'success', text: 'Din adgangskode er ændret.' });
      setPw('');
      setPw2('');
    }
  }

  return (
    <>
      <form className="form" onSubmit={changeEmail}>
        <label>
          <span>
            Skift e-mail <span className="muted small">(nu: {email})</span>
          </span>
          <input type="email" required placeholder="ny@email.dk" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} autoComplete="email" />
        </label>
        <div className="form__actions">
          <button className="btn" disabled={busy === 'email'}>
            {busy === 'email' ? 'Sender…' : 'Skift e-mail'}
          </button>
        </div>
      </form>

      <form className="form" onSubmit={changePassword} style={{ marginTop: '1rem' }}>
        <div className="form__row">
          <label>
            Ny adgangskode
            <input type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
          </label>
          <label>
            Gentag
            <input type="password" required minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          </label>
        </div>
        <div className="form__actions">
          <button className="btn" disabled={busy === 'pw'}>
            {busy === 'pw' ? 'Gemmer…' : 'Skift adgangskode'}
          </button>
        </div>
      </form>

      {msg && <p className={`alert alert--${msg.kind}`}>{msg.text}</p>}

      <div className="account-actions">
        <button className="btn" onClick={() => supabase.auth.signOut()}>
          <LogOut size={16} aria-hidden="true" /> Log ud
        </button>
        <button className="btn" onClick={() => supabase.auth.signOut({ scope: 'global' })} title="Logger ud på telefon, computer osv.">
          Log ud på alle enheder
        </button>
      </div>

      <div className="danger-zone">
        <div>
          <strong>Slet min konto</strong>
          <span className="muted small block">Sletter permanent alt: profil, steder, rejser, noter og billeder.</span>
        </div>
        <button className="btn btn--danger" onClick={() => setDeleting(true)}>
          Slet konto…
        </button>
      </div>

      {deleting && (
        <Modal title="Slet konto permanent" onClose={closeDelete}>
          <DeleteAccount userId={userId} onCancel={closeDelete} />
        </Modal>
      )}
    </>
  );
}

function DeleteAccount({ userId, onCancel }: { userId: string; onCancel: () => void }) {
  const [confirm, setConfirm] = useState('');
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<ExportProgress | null>(null);

  async function exportFirst() {
    try {
      const { blob, filename } = await exportMyData(true, setExporting);
      downloadBlob(blob, filename);
    } catch (err) {
      setError(`Eksporten fejlede: ${errorMessage(err)}`);
    } finally {
      setExporting(null);
    }
  }

  async function run() {
    setError(null);
    try {
      await deleteMyAccount(userId, setStatus);
      // Når kontoen er slettet, logges man ud og sendes til forsiden
    } catch (err) {
      setError(errorMessage(err));
      setStatus(null);
    }
  }

  return (
    <div className="form">
      <p>
        Det her sletter <strong>alt</strong> med det samme: din profil, alle steder, rejser, noter og billeder. Det kan
        ikke fortrydes – heller ikke af os.
      </p>
      <p className="muted small">Vil du gemme dine minder? Download dem først:</p>
      <button className="btn" onClick={exportFirst} disabled={!!exporting || !!status}>
        {exporting ? `${exporting.label} ${exporting.total > 1 ? `${exporting.done}/${exporting.total}` : ''}` : '⬇️ Download alt først'}
      </button>
      <label>
        <span>
          Skriv <strong>SLET</strong> for at bekræfte
        </span>
        <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" disabled={!!status} />
      </label>
      {status && <p className="alert alert--info">{status}</p>}
      {error && <p className="alert alert--error">{error}</p>}
      <div className="form__actions">
        <button className="btn" onClick={onCancel} disabled={!!status}>
          Annuller
        </button>
        <button className="btn btn--danger-solid" onClick={run} disabled={confirm.trim().toUpperCase() !== 'SLET' || !!status}>
          {status ? 'Sletter…' : 'Slet alt permanent'}
        </button>
      </div>
    </div>
  );
}

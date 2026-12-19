import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { toast } from '../lib/toast';
import { Camera, Download, ImagePlus, Trash2, LogOut, Map as MapIcon, Package, Palette, Satellite, Settings, ShieldCheck, Smartphone, UserRound } from 'lucide-react';
import { SectionTitle } from '../components/Title';
import InstallApp from '../components/InstallApp';
import RestoreBackup from '../components/RestoreBackup';
import { Link } from 'react-router-dom';
import Modal from '../components/Modal';
import PrivacyInfo from '../components/PrivacyInfo';
import { createMissingThumbnails, errorMessage, listPlaces, listTrips, removeAvatarFile, uploadAvatar } from '../lib/api';
import Avatar from '../components/Avatar';
import { useUser } from '../lib/auth';
import { flagEmoji } from '../lib/geocode';
import { formatMonth, nights, plural } from '../lib/format';
import { supabase } from '../lib/supabase';
import { COUNTRIES, countryName } from '../lib/countries';
import { setPrefs, usePrefs, type ThemePref } from '../lib/prefs';
import { saveProfile, saveSettings, useAccount } from '../lib/account';
import { countMyData, deleteMyAccount, downloadBlob, exportMyData, type DataCounts, type ExportProgress } from '../lib/myData';
import type { PlaceSummary, Trip, UserSettings } from '../lib/types';
import { locale, t } from '../i18n';
import { outboxOps } from '../lib/outbox';
import { LanguageSegmented } from '../components/LanguagePicker';
import { useBadges } from '../components/Badges';

const AVATARS = ['🧭', '🌍', '✈️', '🧳', '🗺️', '🏔️', '🏝️', '⛵', '🚂', '🚐', '🏕️', '🎒', '📸', '🌴', '🗼', '🐢', '🦊', '🐧', '🦜', '🐳', '🌻', '☀️', '🌙', '⭐'];

const SECTIONS = [
  ['profil', t('Profil')],
  ['app', t('App')],
  ['udseende', t('Udseende')],
  ['billeder', t('Billeder')],
  ['privatliv', t('Privatliv')],
  ['data', t('Dine data')],
  ['konto', t('Konto')],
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

/** Ændringer, der ikke er sendt endnu, slettes ved log ud – spørg først */
function confirmLogout(): boolean {
  const pending = outboxOps().length;
  return pending === 0 || confirm(t('Du har {0}, der endnu ikke er gemt online, fordi du har været uden net. Logger du ud nu, går de tabt. Log ud alligevel?', { 0: plural(pending, 'ændring', 'ændringer') }));
}

export default function ProfilePage() {
  const user = useUser();
  const prefs = usePrefs();
  const { profile, settings, loaded } = useAccount();
  const [places, setPlaces] = useState<PlaceSummary[]>([]);
  const [allPlaces, setAllPlaces] = useState<PlaceSummary[] | null>(null);
  const [trips, setTrips] = useState<Trip[]>([]);
  const badges = useBadges(allPlaces, trips);

  // Profilformular
  const [name, setName] = useState('');
  const [home, setHome] = useState('');
  const [profileMsg, setProfileMsg] = useState<Msg>(null);
  const [busy, setBusy] = useState(false);
  const [settingsMsg, setSettingsMsg] = useState<(Msg & { section: string }) | null>(null);

  useEffect(() => {
    Promise.all([listPlaces(), listTrips()])
      .then(([pl, tr]) => {
        setAllPlaces(pl);
        setTrips(tr);
        setPlaces(pl.filter((x) => x.status === 'visited')); // ønskelisten tæller ikke med
      })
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
      const entry = byCountry.get(key) ?? { name: p.country ?? t('Ukendt land'), code: p.country_code, count: 0 };
      entry.count++;
      byCountry.set(key, entry);
    }
    const countries = [...byCountry.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, locale()));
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
      toast(t("Profilen er gemt"));
    } catch (err) {
      setProfileMsg({ kind: 'error', text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  const [avatarBusy, setAvatarBusy] = useState(false);

  async function changeAvatarPhoto(file: File) {
    setAvatarBusy(true);
    setSettingsMsg(null);
    const old = settings.avatarPhoto;
    try {
      const path = await uploadAvatar(user.id, file);
      await saveSettings(user.id, { avatarPhoto: path });
      await removeAvatarFile(old);
      toast(t("Dit profilbillede er gemt"));
    } catch (err) {
      setSettingsMsg({ section: 'profil', kind: 'error', text: errorMessage(err) });
    } finally {
      setAvatarBusy(false);
    }
  }

  async function clearAvatarPhoto() {
    const old = settings.avatarPhoto;
    await update('profil', { avatarPhoto: null });
    await removeAvatarFile(old);
  }

  /** En emoji erstatter et eget billede */
  async function chooseEmoji(a: string) {
    const old = settings.avatarPhoto;
    await update('profil', { avatar: a, avatarPhoto: null });
    if (old) await removeAvatarFile(old);
  }

  async function update(section: string, patch: Partial<UserSettings>) {
    setSettingsMsg(null);
    try {
      await saveSettings(user.id, patch);
      toast(t("Indstillingen er gemt"));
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
          <Avatar />
        </span>
        <div>
          <h1>{t("Hej")}{profile?.display_name ? `, ${profile.display_name}` : ''} 👋</h1>
          <p className="muted">
            {homeCode && (
              <>
                {flagEmoji(homeCode)} {t("Fra")} {countryName(homeCode)} ·{' '}
              </>
            )}
            {user.email}
          </p>
        </div>
        {badges.length > 0 && (
          <Link to="/statistik#milepaele" className="badges-link profile-hero__badges">
            🏅 {t('{0} af {1} milepæle', { 0: badges.filter((b) => b.achieved).length, 1: badges.length })}
          </Link>
        )}
      </header>

      <div className="stats stats--large">
        <div>
          <strong>{stats.countryCount}</strong>
          <span>{stats.countryCount === 1 ? t("land") : t("lande")}</span>
        </div>
        <div>
          <strong>{places.length}</strong>
          <span>{places.length === 1 ? t("sted") : t("steder")}</span>
        </div>
        <div>
          <strong>{stats.photos}</strong>
          <span>{stats.photos === 1 ? t("billede") : t("billeder")}</span>
        </div>
        <div>
          <strong>{stats.nights}</strong>
          <span>{stats.nights === 1 ? t("nat") : t("nætter")} {t("ude")}</span>
        </div>
      </div>
      {stats.firstTrip && <p className="muted small center">{t("Din første registrerede rejse:")} {formatMonth(stats.firstTrip)}</p>}

      {stats.countries.length > 0 && (
        <section className="card">
          <h2>{t("Lande du har besøgt")}</h2>
          <ul className="country-list">
            {stats.countries.map((c) => (
              <li key={c.code ?? c.name}>
                <span className="country-list__flag">{flagEmoji(c.code)}</span>
                <span>
                  {c.name}
                  {c.code && c.code === homeCode && (
                    <span className="tag">{settings.countHomeCountry ? t("Hjemland") : t("Hjemland · tælles ikke")}</span>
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
          {t("Du har ikke tilføjet nogen steder endnu.")} <Link to="/">{t("Gå til kortet")}</Link> {t("og sæt din første pin.")}
        </p>
      )}

      <nav className="section-nav" aria-label={t("Indstillinger")}>
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`}>
            {label}
          </a>
        ))}
      </nav>

      {/* ─── Profil ─── */}
      <section className="card settings-section" id="profil">
        <SectionTitle icon={UserRound}>{t("Profil")}</SectionTitle>
        <form className="form" onSubmit={submitProfile}>
          <label>
            {t("Visningsnavn")}
            <input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder={t("Dit navn")} />
          </label>
          <label>
            {t("Jeg kommer fra")}
            <div className="input-with-prefix">
              <span>{flagEmoji(home)}</span>
              <select value={home} onChange={(e) => setHome(e.target.value)}>
                <option value="">{t("Vælg land…")}</option>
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
              {busy ? t("Gemmer…") : t("Gem profil")}
            </button>
          </div>
        </form>

        <div className="form__field" style={{ marginTop: '1rem' }}>
          <span className="form__label">{t("Profilbillede")}</span>
          <span className="muted small">{t("Læg dit eget billede op, eller vælg en emoji. Billedet er privat: kun du kan se det.")}</span>
          <div className="avatar-upload">
            <span className="avatar-upload__preview" aria-hidden="true">
              <Avatar />
            </span>
            <label className={`btn${avatarBusy ? ' btn--disabled' : ''}`}>
              <ImagePlus size={16} aria-hidden="true" />{' '}
              {avatarBusy ? t("Lægger billedet op…") : settings.avatarPhoto ? t("Skift billede") : t("Upload billede")}
              <input
                type="file"
                accept="image/*,.heic,.heif"
                className="sr-only"
                disabled={avatarBusy}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void changeAvatarPhoto(file);
                }}
              />
            </label>
            {settings.avatarPhoto && (
              <button type="button" className="btn" onClick={() => void clearAvatarPhoto()} disabled={avatarBusy}>
                <Trash2 size={16} aria-hidden="true" /> {t("Fjern billede")}
              </button>
            )}
          </div>
          <div className="avatar-grid" role="radiogroup" aria-label={t("Profilbillede")}>
            {AVATARS.map((a) => (
              <button
                key={a}
                role="radio"
                aria-checked={!settings.avatarPhoto && settings.avatar === a}
                className={!settings.avatarPhoto && settings.avatar === a ? 'on' : ''}
                onClick={() => void chooseEmoji(a)}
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
        <SectionTitle icon={Smartphone}>{t("App på telefonen")}</SectionTitle>
        <InstallApp />
      </section>

      {/* ─── Udseende ─── */}
      <section className="card settings-section" id="udseende">
        <SectionTitle icon={Palette}>{t("Udseende og kort")}</SectionTitle>
        <p className="muted small">{t("Gælder kun denne enhed og gemmes i din browser.")}</p>
        <div className="form__field">
          <span className="form__label">{t('Sprog')}</span>
          <LanguageSegmented />
        </div>
        <div className="form__field">
          <span className="form__label">{t("Tema")}</span>
          <div className="segmented" role="radiogroup" aria-label={t("Tema")}>
            {(
              [
                ['system', t('💻 Som enheden')],
                ['light', t('☀️ Lys')],
                ['dark', t('🌙 Mørk')],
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
          <span className="form__label">{t("Korttype")}</span>
          <div className="segmented" role="radiogroup" aria-label={t("Korttype")}>
            <button role="radio" aria-checked={prefs.base === 'map'} className={prefs.base === 'map' ? 'on' : ''} onClick={() => setPrefs({ base: 'map' })}>
              <MapIcon size={15} aria-hidden="true" /> {t("Kort (OpenStreetMap)")}
            </button>
            <button
              role="radio"
              aria-checked={prefs.base === 'satellite'}
              className={prefs.base === 'satellite' ? 'on' : ''}
              onClick={() => setPrefs({ base: 'satellite' })}
            >
              <Satellite size={15} aria-hidden="true" /> {t("Satellit (Esri)")}
            </button>
          </div>
        </div>
        <Toggle checked={prefs.countries} onChange={(v) => setPrefs({ countries: v })} title={t("Farv besøgte lande på kortet")} />
      </section>

      {/* ─── Billeder ─── */}
      <section className="card settings-section" id="billeder">
        <SectionTitle icon={Camera}>{t("Billeder")}</SectionTitle>
        <div className="form__field">
          <span className="form__label">{t("Kvalitet ved upload")}</span>
          <div className="segmented" role="radiogroup" aria-label={t("Billedkvalitet")}>
            <button
              role="radio"
              aria-checked={settings.photoQuality === 'standard'}
              className={settings.photoQuality === 'standard' ? 'on' : ''}
              onClick={() => update('billeder', { photoQuality: 'standard' })}
            >
              {t("Standard")}
            </button>
            <button
              role="radio"
              aria-checked={settings.photoQuality === 'high'}
              className={settings.photoQuality === 'high' ? 'on' : ''}
              onClick={() => update('billeder', { photoQuality: 'high' })}
            >
              {t("Høj")}
            </button>
          </div>
          <span className="muted small">
            {t("Standard: 2048 px, ca. 0,5 MB pr. billede. Høj: 3072 px, ca. 1,2 MB – skarpere, men fylder mere. Gælder nye uploads.")}
          </span>
        </div>
        <Toggle checked={settings.saveTakenAt} onChange={(v) => update('billeder', { saveTakenAt: v })} title={t("Gem hvornår billeder er taget")}>
          {t("Bruges til at sortere billeder og foreslå datoer. GPS-position gemmes aldrig.")}
        </Toggle>
        {feedback('billeder')}
        <ThumbnailTool />
      </section>

      {/* ─── Privatliv ─── */}
      <section className="card settings-section" id="privatliv">
        <SectionTitle icon={ShieldCheck}>{t("Privatliv")}</SectionTitle>
        <Toggle checked={settings.lookupNames} onChange={(v) => update('privatliv', { lookupNames: v })} title={t("Find stednavne automatisk")}>
          {t("Når du klikker på kortet eller importerer billeder, slås stedets navn op hos OpenStreetMap ud fra koordinaterne. Slår du det fra, sendes ingen koordinater – så skriver du selv navnet. Søgefeltet virker stadig.")}
        </Toggle>
        <Toggle
          checked={settings.countHomeCountry}
          onChange={(v) => update('privatliv', { countHomeCountry: v })}
          title={t("Tæl mit hjemland med i statistikken")}
        >
          {homeCode
            ? t("Slår du det fra, tæller {0} ikke med i antal lande og % af verden.", { 0: countryName(homeCode) })
            : t("Vælg først dit hjemland under Profil.")}
        </Toggle>
        {feedback('privatliv')}
        <details className="privacy-details">
          <summary>{t("Sådan behandles dine data")}</summary>
          <PrivacyInfo />
        </details>
      </section>

      {/* ─── Dine data ─── */}
      <section className="card settings-section" id="data">
        <SectionTitle icon={Package}>{t("Dine data")}</SectionTitle>
        <DataSection userId={user.id} />
      </section>

      {/* ─── Konto ─── */}
      <section className="card settings-section" id="konto">
        <SectionTitle icon={Settings}>{t("Konto")}</SectionTitle>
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
        text: n ? t("{0} er lavet. Oversigterne loader nu hurtigere.", { 0: plural(n, 'miniature', 'miniaturer') }) : t("Alle dine billeder har allerede miniaturer 👍"),
      });
    } catch (err) {
      setMsg({ kind: 'error', text: errorMessage(err) });
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="form__field">
      <span className="form__label">{t("Hurtigere oversigter")}</span>
      <span className="muted small">
        {t("Nye billeder får automatisk en lille miniature, så gallerier og kort loader hurtigt. Billeder uploadet før den funktion fandtes, kan få en her.")}
      </span>
      {progress ? (
        <div className="import-progress">
          <strong>{progress.total ? t("Laver miniaturer… {0} af {1}", { 0: progress.done, 1: progress.total }) : t("Finder billeder uden miniature…")}</strong>
          <div className="progress progress--world">
            <div className="progress__bar" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </div>
        </div>
      ) : (
        <div>
          <button className="btn" onClick={run}>
            {t("Lav miniaturer til ældre billeder")}
          </button>
        </div>
      )}
      {msg && <p className={`alert alert--${msg.kind} small`}>{msg.text}</p>}
    </div>
  );
}

// ─── Dine data: overblik og eksport ──────────────────────────────────────
function DataSection({ userId }: { userId: string }) {
  const lastBackupAt = useAccount().settings.lastBackupAt;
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
          : `${(blob.size / 1024 / 1024).toLocaleString(locale(), { maximumFractionDigits: 1 })} MB`;
      setMsg({ kind: 'success', text: t("{0} er hentet ({1}).", { 0: filename, 1: size }) });
      toast(t("Dine data er hentet"));
    } catch (err) {
      setMsg({ kind: 'error', text: t("Eksporten fejlede: {0}", { 0: errorMessage(err) }) });
    } finally {
      setProgress(null);
    }
  }

  return (
    <>
      <p>{t("Alt, du har lagt i Rejselogbog, er dit. Du kan når som helst hente det hele med hjem – i åbne formater, der virker uden appen.")}</p>
      <p className="muted small backup-status">
        {lastBackupAt
          ? t('💾 Sidste backup: {0}', { 0: new Date(lastBackupAt).toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' }) })
          : t('💾 Du har ikke taget en backup endnu. Supabases gratis plan gemmer ingen kopi, du selv kan hente – så det er en god idé.')}
      </p>
      {counts && (
        <ul className="data-counts">
          <li>
            <strong>{counts.places}</strong> {t("besøgte steder")}
          </li>
          <li>
            <strong>{counts.wishes}</strong> {t("ønsker")}
          </li>
          <li>
            <strong>{counts.trips}</strong> {t("rejser")}
          </li>
          <li>
            <strong>{counts.photos}</strong> {t("billeder")}
          </li>
        </ul>
      )}
      {progress ? (
        <div className="import-progress">
          <strong>
            {progress.label} {progress.total > 1 && t("{0} af {1}", { 0: progress.done, 1: progress.total })}
          </strong>
          <div className="progress progress--world">
            <div className="progress__bar" style={{ width: `${progress.total ? (progress.done / progress.total) * 100 : 0}%` }} />
          </div>
        </div>
      ) : (
        <div className="data-actions">
          <button className="btn btn--primary" onClick={() => run(true)}>
            <Download size={16} aria-hidden="true" /> {t("Download alt (med billeder)")}
          </button>
          <button className="btn" onClick={() => run(false)}>
            <Download size={16} aria-hidden="true" /> {t("Kun data (uden billeder)")}
          </button>
        </div>
      )}
      <p className="muted small">
        {t("Du får en ZIP-fil med")} <code>data.json</code> {t("(alt samlet),")} <code>steder.csv</code> {t("(regneark),")}{' '}
        <code>steder.geojson</code> {t("(til kortprogrammer som Google Earth) og dine billeder i en mappe pr. sted.")}
      </p>
      <div className="form__field">
        <span className="form__label">{t("Gendan")}</span>
        <span className="muted small">
          {t("Læg en backup ind igen – fx på en ny konto. Steder, du allerede har, springes over, så intet bliver dobbelt.")}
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
      setMsg({ kind: 'success', text: t("Bekræft skiftet via linket, vi har sendt til {0} (og evt. {1}).", { 0: newEmail.trim(), 1: email }) });
      setNewEmail('');
    }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (pw !== pw2) {
      setMsg({ kind: 'error', text: t("De to adgangskoder er ikke ens.") });
      return;
    }
    setBusy('pw');
    setMsg(null);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setBusy(null);
    if (error) setMsg({ kind: 'error', text: errorMessage(error) });
    else {
      setMsg({ kind: 'success', text: t("Din adgangskode er ændret.") });
      setPw('');
      setPw2('');
    }
  }

  return (
    <>
      <form className="form" onSubmit={changeEmail}>
        <label>
          <span>
            {t("Skift e-mail")} <span className="muted small">(nu: {email})</span>
          </span>
          <input type="email" required placeholder="ny@email.dk" value={newEmail} onChange={(e) => setNewEmail(e.target.value)} autoComplete="email" />
        </label>
        <div className="form__actions">
          <button className="btn" disabled={busy === 'email'}>
            {busy === 'email' ? t("Sender…") : t("Skift e-mail")}
          </button>
        </div>
      </form>

      <form className="form" onSubmit={changePassword} style={{ marginTop: '1rem' }}>
        <div className="form__row">
          <label>
            {t("Ny adgangskode")}
            <input type="password" required minLength={6} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
          </label>
          <label>
            {t("Gentag")}
            <input type="password" required minLength={6} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
          </label>
        </div>
        <div className="form__actions">
          <button className="btn" disabled={busy === 'pw'}>
            {busy === 'pw' ? t("Gemmer…") : t("Skift adgangskode")}
          </button>
        </div>
      </form>

      {msg && <p className={`alert alert--${msg.kind}`}>{msg.text}</p>}

      <div className="account-actions">
        <button className="btn" onClick={() => confirmLogout() && supabase.auth.signOut()}>
          <LogOut size={16} aria-hidden="true" /> {t("Log ud")}
        </button>
        <button className="btn" onClick={() => confirmLogout() && supabase.auth.signOut({ scope: 'global' })} title={t("Logger ud på telefon, computer osv.")}>
          {t("Log ud på alle enheder")}
        </button>
      </div>

      <div className="danger-zone">
        <div>
          <strong>{t("Slet min konto")}</strong>
          <span className="muted small block">{t("Sletter permanent alt: profil, steder, rejser, noter og billeder.")}</span>
        </div>
        <button className="btn btn--danger" onClick={() => setDeleting(true)}>
          {t("Slet konto…")}
        </button>
      </div>

      {deleting && (
        <Modal title={t("Slet konto permanent")} onClose={closeDelete}>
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
      setError(t("Eksporten fejlede: {0}", { 0: errorMessage(err) }));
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
        {t("Det her sletter")} <strong>{t("alt")}</strong> {t("med det samme: din profil, alle steder, rejser, noter og billeder. Det kan ikke fortrydes – heller ikke af os.")}
      </p>
      <p className="muted small">{t("Vil du gemme dine minder? Download dem først:")}</p>
      <button className="btn" onClick={exportFirst} disabled={!!exporting || !!status}>
        {exporting ? `${exporting.label} ${exporting.total > 1 ? `${exporting.done}/${exporting.total}` : ''}` : t("⬇️ Download alt først")}
      </button>
      <label>
        <span>
          {t("Skriv")} <strong>SLET</strong> {t("for at bekræfte")}
        </span>
        <input value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" disabled={!!status} />
      </label>
      {status && <p className="alert alert--info">{status}</p>}
      {error && <p className="alert alert--error">{error}</p>}
      <div className="form__actions">
        <button className="btn" onClick={onCancel} disabled={!!status}>
          {t("Annuller")}
        </button>
        <button className="btn btn--danger-solid" onClick={run} disabled={confirm.trim().toUpperCase() !== 'SLET' || !!status}>
          {status ? t("Sletter…") : t("Slet alt permanent")}
        </button>
      </div>
    </div>
  );
}

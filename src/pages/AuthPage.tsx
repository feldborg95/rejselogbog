import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/api';
import { APP_NAME } from '../components/Layout';
import HeroIllustration from '../components/HeroIllustration';
import { ArrowRight, BookOpen, Images, Luggage, Map as MapIcon, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';
import { t } from '../i18n';
import { LanguageSelect } from '../components/LanguagePicker';

const FEATURES = [
  { icon: MapIcon, title: t("Verdenskort med pins"), text: t("Se alle de steder, du har været – og de lande, du har besøgt, farvet ind på kortet.") },
  { icon: Images, title: t("Billeder, der sorterer sig selv"), text: t("Upload dine feriebilleder, så finder appen selv stedet og datoen ud fra billedernes GPS.") },
  { icon: Luggage, title: t("Rejser og ruter"), text: t("Saml flere steder til én rejse, og se ruten tegnet på kortet med kilometer undervejs.") },
  { icon: BookOpen, title: t("Tidslinje og rejseår"), text: t("Bladr i dine minder år for år, og få et flot overblik over hvert år, du kan dele.") },
  { icon: Smartphone, title: t("App på telefonen"), text: t("Læg den på hjemmeskærmen – og se dine steder og billeder, selv uden net på rejsen.") },
  { icon: ShieldCheck, title: t("Dine data er dine"), text: t("Download alt, gendan fra backup eller importér din Google Maps-historik. Når du vil.") },
];

type Mode = 'login' | 'signup' | 'forgot';

// Supabase' fejlbeskeder er på engelsk – oversæt de almindelige
function translate(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return t('Forkert e-mail eller adgangskode.');
  if (/email not confirmed/i.test(msg)) return t('Du skal bekræfte din e-mail først – tjek din indbakke.');
  if (/already registered/i.test(msg)) return t('Der findes allerede en profil med den e-mail. Prøv at logge ind.');
  if (/password should be at least/i.test(msg)) return t('Adgangskoden skal være på mindst 6 tegn.');
  if (/rate limit/i.test(msg)) return t('For mange forsøg – vent lidt og prøv igen.');
  return msg;
}

export default function AuthPage() {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  function switchMode(m: Mode) {
    setMode(m);
    setError(null);
    setInfo(null);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { display_name: name.trim() }, emailRedirectTo: window.location.origin },
        });
        if (error) throw error;
        if (!data.session) {
          setInfo(t("Næsten færdig! Vi har sendt en bekræftelsesmail til {0}. Klik på linket for at aktivere din profil.", { 0: email }));
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) throw error;
        setInfo(t("Hvis der findes en profil med den e-mail, har vi sendt et link til at nulstille adgangskoden."));
      }
    } catch (err) {
      setError(translate(errorMessage(err)));
    } finally {
      setBusy(false);
    }
  }

  function goTo(m: Mode) {
    switchMode(m);
    document.getElementById('kom-i-gang')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  return (
    <div className="landing">
      <header className="landing__top">
        <span className="brand">
          <img src="/favicon.svg" alt="" width={28} height={28} />
          <span>{APP_NAME}</span>
        </span>
        <span className="landing__top-actions">
          <LanguageSelect />
          <button className="btn btn--small" onClick={() => goTo('login')}>
            {t("Log ind")}
          </button>
        </span>
      </header>

      <section className="landing__hero">
        <div className="landing__intro">
          <span className="landing__kicker">
            <Sparkles size={16} aria-hidden="true" /> {t("Din personlige rejselogbog")}
          </span>
          <h1>
            {t("Alle dine rejser.")}
            <br />
            <span className="landing__accent">{t("Ét sted.")}</span>
          </h1>
          <p className="landing__lead">
            {t("Sæt pins på verdenskortet, gem billederne fra hver tur og se dine rejser vokse – år for år. Uden reklamer og uden at nogen kigger med.")}
          </p>
          <div className="landing__cta">
            <button className="btn btn--primary btn--large" onClick={() => goTo('signup')}>
              {t("Opret gratis profil")} <ArrowRight size={18} aria-hidden="true" />
            </button>
            <button className="btn btn--large" onClick={() => goTo('login')}>
              {t("Jeg har en profil")}
            </button>
          </div>
          <HeroIllustration />
        </div>

        <div className="card auth__card" id="kom-i-gang">
          {mode !== 'forgot' && (
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={mode === 'login'} onClick={() => switchMode('login')}>
                {t("Log ind")}
              </button>
              <button role="tab" aria-selected={mode === 'signup'} onClick={() => switchMode('signup')}>
                {t("Opret profil")}
              </button>
            </div>
          )}
          {mode === 'forgot' && <h2>{t("Nulstil adgangskode")}</h2>}

          <form className="form" onSubmit={submit}>
            {mode === 'signup' && (
              <label>
                {t("Dit navn")}
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
              </label>
            )}
            <label>
              {t("E-mail")}
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            {mode !== 'forgot' && (
              <label>
                {t("Adgangskode")}
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                />
              </label>
            )}

            {error && <p className="alert alert--error">{error}</p>}
            {info && <p className="alert alert--success">{info}</p>}

            <button className="btn btn--primary btn--block" disabled={busy}>
              {busy ? t("Vent…") : mode === 'login' ? t("Log ind") : mode === 'signup' ? t("Opret profil") : t("Send link")}
            </button>
          </form>

          <p className="center small">
            {mode === 'login' && (
              <button className="link" onClick={() => switchMode('forgot')}>
                {t("Glemt adgangskode?")}
              </button>
            )}
            {mode === 'forgot' && (
              <button className="link" onClick={() => switchMode('login')}>
                {t("← Tilbage til log ind")}
              </button>
            )}
          </p>
        </div>
      </section>

      <section className="landing__section" aria-labelledby="funktioner">
        <h2 id="funktioner">{t("Alt, hvad en rejselogbog skal kunne")}</h2>
        <div className="feature-grid">
          {FEATURES.map(({ icon: Icon, title, text }) => (
            <article key={title} className="feature">
              <span className="feature__icon" aria-hidden="true">
                <Icon size={22} />
              </span>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing__section landing__promise" aria-labelledby="loefte">
        <ShieldCheck size={36} aria-hidden="true" />
        <div>
          <h2 id="loefte">{t("Dine minder er dine")}</h2>
          <p>
            {t("Ingen sporing, ingen reklamer, ingen salg af data. Dine steder og billeder kan kun ses af dig, og du kan når som helst hente det hele med hjem – eller slette det med ét klik.")}
          </p>
          <Link to="/privatliv">{t("Sådan behandles dine data →")}</Link>
        </div>
      </section>

      <section className="landing__section landing__final">
        <h2>{t("Klar til at samle dine rejser?")}</h2>
        <button className="btn btn--primary btn--large" onClick={() => goTo('signup')}>
          {t("Opret gratis profil")} <ArrowRight size={18} aria-hidden="true" />
        </button>
      </section>

      <footer className="landing__footer">
        <span>
          {APP_NAME} {t("· Kort © OpenStreetMap-bidragydere")}
        </span>
        <Link to="/privatliv">{t("Privatliv")}</Link>
      </footer>
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/api';
import { APP_NAME } from '../components/Layout';
import HeroIllustration from '../components/HeroIllustration';
import { ArrowRight, BookOpen, Images, Luggage, Map as MapIcon, ShieldCheck, Smartphone, Sparkles } from 'lucide-react';

const FEATURES = [
  { icon: MapIcon, title: 'Verdenskort med pins', text: 'Se alle de steder, du har været – og de lande, du har besøgt, farvet ind på kortet.' },
  { icon: Images, title: 'Billeder, der sorterer sig selv', text: 'Upload dine feriebilleder, så finder appen selv stedet og datoen ud fra billedernes GPS.' },
  { icon: Luggage, title: 'Rejser og ruter', text: 'Saml flere steder til én rejse, og se ruten tegnet på kortet med kilometer undervejs.' },
  { icon: BookOpen, title: 'Tidslinje og rejseår', text: 'Bladr i dine minder år for år, og få et flot overblik over hvert år, du kan dele.' },
  { icon: Smartphone, title: 'App på telefonen', text: 'Læg den på hjemmeskærmen – og se dine steder og billeder, selv uden net på rejsen.' },
  { icon: ShieldCheck, title: 'Dine data er dine', text: 'Download alt, gendan fra backup eller importér din Google Maps-historik. Når du vil.' },
];

type Mode = 'login' | 'signup' | 'forgot';

// Supabase' fejlbeskeder er på engelsk – oversæt de almindelige
function translate(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'Forkert e-mail eller adgangskode.';
  if (/email not confirmed/i.test(msg)) return 'Du skal bekræfte din e-mail først – tjek din indbakke.';
  if (/already registered/i.test(msg)) return 'Der findes allerede en profil med den e-mail. Prøv at logge ind.';
  if (/password should be at least/i.test(msg)) return 'Adgangskoden skal være på mindst 6 tegn.';
  if (/rate limit/i.test(msg)) return 'For mange forsøg – vent lidt og prøv igen.';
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
          setInfo(`Næsten færdig! Vi har sendt en bekræftelsesmail til ${email}. Klik på linket for at aktivere din profil.`);
        }
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin });
        if (error) throw error;
        setInfo('Hvis der findes en profil med den e-mail, har vi sendt et link til at nulstille adgangskoden.');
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
        <button className="btn btn--small" onClick={() => goTo('login')}>
          Log ind
        </button>
      </header>

      <section className="landing__hero">
        <div className="landing__intro">
          <span className="landing__kicker">
            <Sparkles size={16} aria-hidden="true" /> Din personlige rejselogbog
          </span>
          <h1>
            Alle dine rejser.
            <br />
            <span className="landing__accent">Ét sted.</span>
          </h1>
          <p className="landing__lead">
            Sæt pins på verdenskortet, gem billederne fra hver tur og se dine rejser vokse – år for år. Uden reklamer og
            uden at nogen kigger med.
          </p>
          <div className="landing__cta">
            <button className="btn btn--primary btn--large" onClick={() => goTo('signup')}>
              Opret gratis profil <ArrowRight size={18} aria-hidden="true" />
            </button>
            <button className="btn btn--large" onClick={() => goTo('login')}>
              Jeg har en profil
            </button>
          </div>
          <HeroIllustration />
        </div>

        <div className="card auth__card" id="kom-i-gang">
          {mode !== 'forgot' && (
            <div className="tabs" role="tablist">
              <button role="tab" aria-selected={mode === 'login'} onClick={() => switchMode('login')}>
                Log ind
              </button>
              <button role="tab" aria-selected={mode === 'signup'} onClick={() => switchMode('signup')}>
                Opret profil
              </button>
            </div>
          )}
          {mode === 'forgot' && <h2>Nulstil adgangskode</h2>}

          <form className="form" onSubmit={submit}>
            {mode === 'signup' && (
              <label>
                Dit navn
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" />
              </label>
            )}
            <label>
              E-mail
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            </label>
            {mode !== 'forgot' && (
              <label>
                Adgangskode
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
              {busy ? 'Vent…' : mode === 'login' ? 'Log ind' : mode === 'signup' ? 'Opret profil' : 'Send link'}
            </button>
          </form>

          <p className="center small">
            {mode === 'login' && (
              <button className="link" onClick={() => switchMode('forgot')}>
                Glemt adgangskode?
              </button>
            )}
            {mode === 'forgot' && (
              <button className="link" onClick={() => switchMode('login')}>
                ← Tilbage til log ind
              </button>
            )}
          </p>
        </div>
      </section>

      <section className="landing__section" aria-labelledby="funktioner">
        <h2 id="funktioner">Alt, hvad en rejselogbog skal kunne</h2>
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
          <h2 id="loefte">Dine minder er dine</h2>
          <p>
            Ingen sporing, ingen reklamer, ingen salg af data. Dine steder og billeder kan kun ses af dig, og du kan når som
            helst hente det hele med hjem – eller slette det med ét klik.
          </p>
          <Link to="/privatliv">Sådan behandles dine data →</Link>
        </div>
      </section>

      <section className="landing__section landing__final">
        <h2>Klar til at samle dine rejser?</h2>
        <button className="btn btn--primary btn--large" onClick={() => goTo('signup')}>
          Opret gratis profil <ArrowRight size={18} aria-hidden="true" />
        </button>
      </section>

      <footer className="landing__footer">
        <span>
          {APP_NAME} · Kort © OpenStreetMap-bidragydere
        </span>
        <Link to="/privatliv">Privatliv</Link>
      </footer>
    </div>
  );
}

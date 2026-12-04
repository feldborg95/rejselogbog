import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/api';
import { APP_NAME } from '../components/Layout';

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

  return (
    <div className="auth">
      <div className="auth__hero">
        <img src="/favicon.svg" alt="" width={64} height={64} />
        <h1>{APP_NAME}</h1>
        <p>Dit personlige rejsebibliotek. Sæt pins på verdenskortet, skriv noter og gem billederne fra alle de steder, du har været.</p>
        <p className="auth__promise">
          🔒 Ingen sporing, ingen reklamer. Dine minder er dine – du kan altid hente det hele med hjem eller slette det.{' '}
          <Link to="/privatliv">Læs mere</Link>
        </p>
      </div>

      <div className="card auth__card">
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
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { supabase } from '../lib/supabase';
import { errorMessage } from '../lib/api';
import { useAuth } from '../lib/auth';
import { t } from '../i18n';

export default function NewPasswordPage() {
  const { doneRecovering } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(errorMessage(error));
    else doneRecovering();
  }

  return (
    <div className="auth">
      <div className="card auth__card">
        <h2>{t("Vælg en ny adgangskode")}</h2>
        <form className="form" onSubmit={submit}>
          <label>
            {t("Ny adgangskode")}
            <input
              type="password"
              required
              minLength={6}
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p className="alert alert--error">{error}</p>}
          <button className="btn btn--primary btn--block" disabled={busy}>
            {busy ? t("Gemmer…") : t("Gem adgangskode")}
          </button>
        </form>
      </div>
    </div>
  );
}

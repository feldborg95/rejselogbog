import { Component, type ErrorInfo, type ReactNode } from 'react';

interface State {
  error: Error | null;
}

/** Viser en fejlside i stedet for en hvid skærm, hvis en side går ned */
export default class ErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Siden gik ned:', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="page page--narrow">
        <h1>Hov, noget gik galt 😕</h1>
        <p>Siden kunne ikke vises. Prøv at genindlæse. Hvis fejlen bliver ved, så send teksten herunder videre.</p>
        <pre className="error-details">{error.message}</pre>
        <p className="muted small">
          Har appen lige fået nye funktioner? Så skal databasen måske opdateres: kør <code>supabase/schema.sql</code> igen
          i Supabase (SQL Editor).
        </p>
        <div className="form__actions" style={{ justifyContent: 'flex-start' }}>
          <button className="btn btn--primary" onClick={() => window.location.reload()}>
            Genindlæs
          </button>
          <a className="btn" href="/">
            Til forsiden
          </a>
        </div>
      </div>
    );
  }
}

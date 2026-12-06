import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { resetAccount } from './account';
import { clearOfflineData } from './pwa';

interface AuthState {
  session: Session | null;
  user: User | null;
  loading: boolean;
  /** Sat når brugeren kommer ind via et "nulstil adgangskode"-link */
  recovering: boolean;
  doneRecovering: () => void;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      if (event === 'SIGNED_OUT') {
        resetAccount();
        void clearOfflineData(); // intet fra din konto bliver liggende på enheden
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider
      value={{ session, user: session?.user ?? null, loading, recovering, doneRecovering: () => setRecovering(false) }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth skal bruges inden for <AuthProvider>');
  return ctx;
}

/** Til sider bag login – brugeren findes altid her */
export function useUser(): User {
  const { user } = useAuth();
  if (!user) throw new Error('Ikke logget ind');
  return user;
}

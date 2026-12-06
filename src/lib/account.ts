import { useSyncExternalStore } from 'react';
import { supabase } from './supabase';
import type { Profile, UserSettings } from './types';
import { t } from '../i18n';

// Profil og personlige indstillinger, hentet én gang efter login og delt i hele appen.

export const DEFAULT_SETTINGS: UserSettings = {
  avatar: '🧭',
  countHomeCountry: true,
  lookupNames: true,
  saveTakenAt: true,
  photoQuality: 'standard',
};

interface AccountState {
  profile: Profile | null;
  settings: UserSettings;
  loaded: boolean;
}

let state: AccountState = { profile: null, settings: DEFAULT_SETTINGS, loaded: false };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((fn) => fn());

function set(patch: Partial<AccountState>) {
  state = { ...state, ...patch };
  emit();
}

function withDefaults(profile: Profile | null): UserSettings {
  return { ...DEFAULT_SETTINGS, ...(profile?.settings ?? {}) };
}

export function useAccount(): AccountState {
  return useSyncExternalStore(
    (fn) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    () => state,
  );
}

/** Aktuelle indstillinger uden for React (fx ved upload) */
export function getSettings(): UserSettings {
  return state.settings;
}

export async function loadAccount(userId: string): Promise<void> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw error;
  const profile = data as Profile | null;
  set({ profile, settings: withDefaults(profile), loaded: true });
}

export function resetAccount() {
  set({ profile: null, settings: DEFAULT_SETTINGS, loaded: false });
}

export async function saveProfile(
  userId: string,
  patch: Partial<Pick<Profile, 'display_name' | 'home_country_code'>>,
): Promise<Profile> {
  const { data, error } = await supabase.from('profiles').upsert({ id: userId, ...patch }).select().single();
  if (error) throw error;
  const profile = data as Profile;
  set({ profile, settings: withDefaults(profile) });
  return profile;
}

/** Gemmer indstillinger på kontoen. Viser ændringen med det samme og ruller tilbage ved fejl. */
export async function saveSettings(userId: string, patch: Partial<UserSettings>): Promise<void> {
  const before = state.settings;
  const next = { ...before, ...patch };
  set({ settings: next });
  const { error } = await supabase.from('profiles').upsert({ id: userId, settings: next });
  if (error) {
    set({ settings: before });
    if (/settings/i.test(error.message)) {
      throw new Error(t("Databasen mangler opdateringen til indstillinger. Kør supabase/schema.sql igen i Supabase."));
    }
    throw error;
  }
  set({ profile: state.profile ? { ...state.profile, settings: next } : state.profile });
}

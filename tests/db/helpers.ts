import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export const URL = process.env.VITE_SUPABASE_URL ?? '';
export const ANON = process.env.VITE_SUPABASE_ANON_KEY ?? '';
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';

/** True når der er en lokal Supabase at teste mod */
export const hasDb = Boolean(URL && ANON && SERVICE);

const opts = { auth: { persistSession: false, autoRefreshToken: false } };

/** Administrator-klient (kun til at oprette og rydde op efter testbrugere) */
export const admin = (): SupabaseClient => createClient(URL, SERVICE, opts);

export interface TestUser {
  id: string;
  email: string;
  password: string;
  client: SupabaseClient;
}

/** Opret en bruger og log ind som den med en egen klient */
export async function newUser(label: string): Promise<TestUser> {
  const email = `${label}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}@test.local`;
  const password = 'test-password-123';
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const client = createClient(URL, ANON, opts);
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, password, client };
}

/** Fjern en testbruger og alle dens filer (ignorerer brugere, der allerede er slettet) */
export async function removeUser(user: TestUser | undefined) {
  if (!user) return;
  const a = admin();
  const { data: folders } = await a.storage.from('photos').list(user.id);
  for (const f of folders ?? []) {
    const { data: files } = await a.storage.from('photos').list(`${user.id}/${f.name}`);
    const paths = (files ?? []).map((x) => `${user.id}/${f.name}/${x.name}`);
    if (paths.length) await a.storage.from('photos').remove(paths);
  }
  await a.auth.admin.deleteUser(user.id).catch(() => undefined);
}

/** Et lille gyldigt JPEG-billede (1×1 px) */
export const JPEG = Buffer.from(
  '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==',
  'base64',
);

export const placeInput = (name: string, extra: Record<string, unknown> = {}) => ({
  name,
  country: 'Portugal',
  country_code: 'PT',
  lat: 38.72,
  lng: -9.14,
  visited_from: '2024-12-01',
  visited_to: '2024-12-08',
  notes: null,
  trip_id: null,
  status: 'visited',
  rating: null,
  tags: [],
  ...extra,
});

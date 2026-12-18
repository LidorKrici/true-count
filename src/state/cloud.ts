import type { SupabaseClient } from '@supabase/supabase-js';
import { create } from 'zustand';
import { emptyProgress, mergeProgress, snapshot, useProgress, type ProgressData } from './progress';

const URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** False until the project's Supabase keys are present in the environment. */
export const cloudConfigured = Boolean(URL && KEY);

export type SyncState = 'idle' | 'syncing' | 'synced' | 'error';
export type AuthError = 'credentials' | 'exists' | 'weak' | 'confirm' | 'network' | 'unknown';

interface AuthStore {
  ready: boolean;
  email: string | null;
  userId: string | null;
  sync: SyncState;
  syncedAt: number;
}

export const useAuth = create<AuthStore>(() => ({
  ready: !cloudConfigured,
  email: null,
  userId: null,
  sync: 'idle',
  syncedAt: 0,
}));

let client: SupabaseClient | null = null;
let pushTimer: ReturnType<typeof setTimeout> | undefined;
let applyingRemote = false;

async function getClient(): Promise<SupabaseClient | null> {
  if (!cloudConfigured) return null;
  if (client) return client;
  const { createClient } = await import('@supabase/supabase-js');
  client = createClient(URL!, KEY!, {
    auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return client;
}

function classify(message: string | undefined): AuthError {
  const m = (message ?? '').toLowerCase();
  if (m.includes('invalid login') || m.includes('invalid credentials')) return 'credentials';
  if (m.includes('already registered') || m.includes('already exists')) return 'exists';
  if (m.includes('password')) return 'weak';
  if (m.includes('confirm')) return 'confirm';
  if (m.includes('fetch') || m.includes('network')) return 'network';
  return 'unknown';
}

async function pull(userId: string): Promise<ProgressData | null> {
  const db = await getClient();
  if (!db) return null;
  const { data, error } = await db.from('user_state').select('data').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  if (!data?.data) return null;
  return { ...emptyProgress(), ...(data.data as Partial<ProgressData>) };
}

async function push(userId: string): Promise<void> {
  const db = await getClient();
  if (!db) return;
  const data = snapshot(useProgress.getState());
  const { error } = await db
    .from('user_state')
    .upsert({ user_id: userId, data, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
  if (error) throw error;
}

/** Pull the cloud copy, merge it with this device, and write the result back. */
export async function syncNow(): Promise<void> {
  const { userId } = useAuth.getState();
  if (!userId) return;
  useAuth.setState({ sync: 'syncing' });
  try {
    const remote = await pull(userId);
    if (remote) {
      const merged = mergeProgress(snapshot(useProgress.getState()), remote);
      applyingRemote = true;
      useProgress.getState().replace(merged);
      applyingRemote = false;
    }
    await push(userId);
    useAuth.setState({ sync: 'synced', syncedAt: Date.now() });
  } catch {
    applyingRemote = false;
    useAuth.setState({ sync: 'error' });
  }
}

function schedulePush(): void {
  const { userId } = useAuth.getState();
  if (!userId || applyingRemote) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(async () => {
    useAuth.setState({ sync: 'syncing' });
    try {
      await push(userId);
      useAuth.setState({ sync: 'synced', syncedAt: Date.now() });
    } catch {
      useAuth.setState({ sync: 'error' });
    }
  }, 2500);
}

/** Overwrite the cloud copy with this device's, skipping the merge. Used after a reset. */
export async function pushNow(): Promise<void> {
  const { userId } = useAuth.getState();
  if (!userId) return;
  clearTimeout(pushTimer);
  try {
    await push(userId);
    useAuth.setState({ sync: 'synced', syncedAt: Date.now() });
  } catch {
    useAuth.setState({ sync: 'error' });
  }
}

export async function initCloud(): Promise<void> {
  const db = await getClient();
  if (!db) return;

  db.auth.onAuthStateChange((event, session) => {
    const user = session?.user ?? null;
    const prev = useAuth.getState().userId;
    useAuth.setState({ ready: true, email: user?.email ?? null, userId: user?.id ?? null });
    if (user && user.id !== prev && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) {
      // Defer: Supabase warns against awaiting its own calls inside this callback.
      setTimeout(() => void syncNow(), 0);
    }
    if (!user) useAuth.setState({ sync: 'idle' });
  });

  useProgress.subscribe((state, prev) => {
    if (state.updatedAt !== prev.updatedAt) schedulePush();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && useAuth.getState().userId) void syncNow();
  });
}

export async function signIn(email: string, password: string): Promise<AuthError | null> {
  const db = await getClient();
  if (!db) return 'unknown';
  const { error } = await db.auth.signInWithPassword({ email, password });
  return error ? classify(error.message) : null;
}

/** Returns "confirm" when the project requires the user to verify their email first. */
export async function signUp(email: string, password: string): Promise<AuthError | null> {
  const db = await getClient();
  if (!db) return 'unknown';
  const { data, error } = await db.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin + window.location.pathname },
  });
  if (error) return classify(error.message);
  return data.session ? null : 'confirm';
}

export async function signInWithGoogle(): Promise<AuthError | null> {
  const db = await getClient();
  if (!db) return 'unknown';
  const { error } = await db.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: window.location.origin + window.location.pathname },
  });
  return error ? classify(error.message) : null;
}

export async function signOut(): Promise<void> {
  const db = await getClient();
  await db?.auth.signOut();
}

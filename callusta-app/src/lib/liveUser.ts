import { supabase } from './supabase';

// Sync cache of the signed-in Supabase user id, so the repositories can read it
// without awaiting getSession on every call. Seeded by initLiveUser() before the
// navigator renders, then kept current by the auth listener.
let uid: string | null = null;
supabase?.auth.onAuthStateChange((_e, s) => {
  uid = s?.user.id ?? null;
});
export const liveUserId = () => uid;

/** Await once at startup (App.tsx) so no screen reads a stale null uid. */
export async function initLiveUser(): Promise<void> {
  if (!supabase) return;
  const { data } = await supabase.auth.getSession();
  uid = data.session?.user.id ?? null;
}

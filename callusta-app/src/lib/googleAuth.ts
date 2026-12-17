import { isSupabaseConfigured, supabase } from './supabase';
import { isAppRole } from './roleRoute';
import { unregisterPush } from './push';
import type { Role } from '../navigation/types';

export type GoogleResult =
  | { status: 'ok'; role: Role }
  | { status: 'needsRole' }
  | { status: 'cancelled' }
  | { status: 'error' };

const webClientId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
/** Without the web client ID Google returns no token, so the button stays hidden. */
export const isGoogleConfigured = isSupabaseConfigured && !!webClientId;

let configured = false;

// Lazy require: the native module is absent in Expo Go, so demo mode must not import it.
function gsi() {
  const m = require('@react-native-google-signin/google-signin') as typeof import('@react-native-google-signin/google-signin');
  if (!configured) {
    m.GoogleSignin.configure({
      webClientId,
      iosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID,
    });
    configured = true;
  }
  return m;
}

/** getUser() verifies the JWT server-side; role comes from profiles, never the token. */
export async function loadLiveRole(): Promise<GoogleResult> {
  if (!supabase) return { status: 'error' };
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return { status: 'error' };
  const { data, error } = await supabase.from('profiles').select('role, role_chosen').eq('id', u.user.id).single();
  if (error || !data) return { status: 'error' };
  if (!data.role_chosen) return { status: 'needsRole' };
  return isAppRole(data.role) ? { status: 'ok', role: data.role } : { status: 'error' };
}

function failed(reason: string): GoogleResult {
  console.warn('google sign-in failed:', reason);
  return { status: 'error' };
}

export async function signInWithGoogle(): Promise<GoogleResult> {
  if (!supabase) return { status: 'error' };
  try {
    const { GoogleSignin, isSuccessResponse } = gsi();
    await GoogleSignin.hasPlayServices();
    const res = await GoogleSignin.signIn();
    if (!isSuccessResponse(res)) return { status: 'cancelled' };
    const token = res.data.idToken;
    if (!token) return failed('no id token');
    const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token });
    if (error) return failed(error.code ?? error.message);
    return loadLiveRole();
  } catch (e) {
    // DEVELOPER_ERROR (10) = this build's signing key is not registered with Google.
    return failed((e as { code?: string }).code ?? String(e));
  }
}

export async function chooseInitialRole(role: Role): Promise<boolean> {
  if (!supabase) return false;
  const { error } = await supabase.rpc('set_initial_role', { p_role: role });
  return !error;
}

export async function signOutLive() {
  await unregisterPush();
  try { await gsi().GoogleSignin.signOut(); } catch { /* not signed in with Google */ }
  await supabase?.auth.signOut();
}

// Links that open the app. The scheme is set in app.json, so they work in an
// installed build, not in Expo Go. RESET_PASSWORD_URL must also be listed under
// Auth > URL Configuration > Redirect URLs in the Supabase project.
export const RESET_PASSWORD_URL = 'callusta://reset-password';

export type RecoveryTokens = { access_token: string; refresh_token: string };

/** Tokens from a Supabase password-reset link, or null for any other link.
 * Supabase puts them in the URL fragment (implicit flow). */
export function parseRecoveryLink(url: string): RecoveryTokens | null {
  const [base, fragment] = url.split('#');
  if (!fragment || !base.includes('reset-password')) return null;
  const p = new URLSearchParams(fragment);
  const access_token = p.get('access_token');
  const refresh_token = p.get('refresh_token');
  return p.get('type') === 'recovery' && access_token && refresh_token ? { access_token, refresh_token } : null;
}

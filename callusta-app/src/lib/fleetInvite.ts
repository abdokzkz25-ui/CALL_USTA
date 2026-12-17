import AsyncStorage from '@react-native-async-storage/async-storage';
import { getProfile } from './demoAuth';
import { supabase } from './supabase';
import { notify } from '../components/Toast';

// A driver tapping a fleet join-link lands on signup with the token; it's
// kept in AsyncStorage so it survives the app being closed in between.
const PENDING_INVITE_KEY = 'callusta_pending_fleet_invite_token';

// Demo mode — every join-link links the driver to the one seeded fleet.
const DEMO_FLEET_ID = 'demo-fleet';

export async function setPendingInviteToken(token: string) {
  await AsyncStorage.setItem(PENDING_INVITE_KEY, token);
}

async function getPendingInviteToken(): Promise<string | null> {
  return AsyncStorage.getItem(PENDING_INVITE_KEY);
}

async function clearPendingInviteToken() {
  await AsyncStorage.removeItem(PENDING_INVITE_KEY);
}

/**
 * Call once signed in AND the role is chosen: set_initial_role (0030) refuses
 * an account that already has a fleet. Redeems the pending invite, if any. The
 * token is kept only when the request never reached the server.
 */
export async function redeemPendingInviteIfAny(t: (key: string) => string): Promise<void> {
  const token = await getPendingInviteToken();
  if (!token) return;

  if (supabase) {
    const { error } = await supabase.rpc('redeem_fleet_invite', { p_token: token });
    // Postgres and PostgREST errors carry a code; a network failure does not.
    if (!error || error.code) await clearPendingInviteToken();
    notify(t(error ? 'toast.fleetLinkFailed' : 'toast.fleetLinked'));
    return;
  }

  await clearPendingInviteToken();
  const profile = getProfile();
  if (!profile || profile.role !== 'driver') return;
  profile.fleet_id = DEMO_FLEET_ID;
  profile.employment_type = 'company-driver';
  notify(t('toast.fleetLinked'));
}

import AsyncStorage from '@react-native-async-storage/async-storage';
import { getProfile } from './demoAuth';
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
 * Call once signed in — redeems whatever invite token is pending, if any,
 * and always clears it after one attempt (no silent retries).
 */
export async function redeemPendingInviteIfAny(): Promise<void> {
  const token = await getPendingInviteToken();
  if (!token) return;
  await clearPendingInviteToken();

  const profile = getProfile();
  if (!profile || profile.role !== 'driver') return;
  profile.fleet_id = DEMO_FLEET_ID;
  profile.employment_type = 'company-driver';
  notify("You're now linked to your fleet.");
}

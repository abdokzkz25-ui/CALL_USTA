import { Platform } from 'react-native';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { supabase } from './supabase';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

let lastToken: string | null = null;

// Push is best-effort, but failures are logged (error code only, never the token).
const warn = (step: string, e: unknown) => console.warn(`push: ${step} failed`, (e as { code?: string })?.code ?? (e as Error)?.name ?? 'unknown');

/** Registers this device's Expo push token for the signed-in user. Silent no-op on emulators / denied permission. */
export async function registerForPush(): Promise<void> {
  try {
    if (!supabase || !Device.isDevice || Platform.OS === 'web') return;
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return;
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'default', importance: Notifications.AndroidImportance.MAX });
    }
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') status = (await Notifications.requestPermissionsAsync()).status;
    if (status !== 'granted') return;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) return;
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    lastToken = token;
    // RPC (0029): the last user to sign in on this device takes over the token row.
    const { error } = await supabase.rpc('register_push_token', { p_token: token, p_platform: Platform.OS });
    if (error) warn('register_push_token', { code: error.code });
  } catch (e) {
    warn('register', e);
  }
}

/** Call BEFORE signing out (RLS needs the session). */
export async function unregisterPush(): Promise<void> {
  try {
    if (supabase && lastToken) {
      const { error } = await supabase.from('push_tokens').delete().eq('token', lastToken);
      if (error) warn('unregister', { code: error.code });
    }
  } catch (e) {
    warn('unregister', e);
  }
  lastToken = null;
}

/** SIGNED_OUT: the session is already gone (RLS would reject a delete), so just forget the token. */
export function clearPushState(): void {
  lastToken = null;
}

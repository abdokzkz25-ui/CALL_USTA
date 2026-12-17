// Makes `new URL()` work in React Native (used to parse join-fleet links).
import 'react-native-url-polyfill/auto';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'expo-status-bar';
import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import { supabase } from './src/lib/supabase';
import { registerForPush, clearPushState } from './src/lib/push';
import { initLiveUser, liveUserId } from './src/lib/liveUser';
import { setPreviewJobId, switchActiveJobTo } from './src/data/jobsRepository';
import { isAppRole } from './src/lib/roleRoute';
import { canOpenNotificationJob, pushRouteForJob } from './src/lib/pushRoute';
import { useFonts } from 'expo-font';
import { Archivo_700Bold, Archivo_800ExtraBold } from '@expo-google-fonts/archivo';
import { IBMPlexSans_400Regular, IBMPlexSans_600SemiBold, IBMPlexSans_700Bold } from '@expo-google-fonts/ibm-plex-sans';
import { IBMPlexMono_600SemiBold } from '@expo-google-fonts/ibm-plex-mono';
import { RootStackParamList } from './src/navigation/types';
import { I18nProvider } from './src/i18n';
import { ToastHost } from './src/components/Toast';
import { setPendingInviteToken } from './src/lib/fleetInvite';
import { parseRecoveryLink } from './src/lib/authLinks';
import WelcomeScreen from './src/screens/WelcomeScreen';
import AuthScreen from './src/screens/AuthScreen';
import ForgotPasswordScreen from './src/screens/ForgotPasswordScreen';
import ResetPasswordScreen from './src/screens/ResetPasswordScreen';
import RolePickerScreen from './src/screens/RolePickerScreen';
import HomeScreen from './src/screens/HomeScreen';
import MatchingScreen from './src/screens/MatchingScreen';
import QuoteScreen from './src/screens/QuoteScreen';
import TrackingScreen from './src/screens/TrackingScreen';
import ChatScreen from './src/screens/ChatScreen';
import PaymentScreen from './src/screens/PaymentScreen';
import InvoiceScreen from './src/screens/InvoiceScreen';
import MechanicDashboardScreen from './src/screens/MechanicDashboardScreen';
import MechanicJobScreen from './src/screens/MechanicJobScreen';
import MechanicTrackingScreen from './src/screens/MechanicTrackingScreen';
import TowingCompanyDashboardScreen from './src/screens/TowingCompanyDashboardScreen';
import TowingJobScreen from './src/screens/TowingJobScreen';
import FleetApprovalScreen from './src/screens/FleetApprovalScreen';
import EdgeNoMechanicScreen from './src/screens/EdgeNoMechanicScreen';
import EdgeDeclinedScreen from './src/screens/EdgeDeclinedScreen';
import EdgeFleetDeclinedScreen from './src/screens/EdgeFleetDeclinedScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import RepairHistoryScreen from './src/screens/RepairHistoryScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();
const navigationRef = createNavigationContainerRef<RootStackParamList>();

/** A fleet manager's driver join-link: callusta://join-fleet?token=...
 * (real scheme — only opens directly from a standalone/EAS build, not
 * Expo Go, same limitation this project already has for the splash
 * screen). */
function extractJoinFleetToken(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.hostname !== 'join-fleet' && !parsed.pathname.includes('join-fleet')) return null;
    return new URLSearchParams(parsed.search).get('token');
  } catch {
    return null;
  }
}

// Demo mode — accounts live in memory, so every launch starts signed out
// on Welcome (see src/lib/demoAuth.ts).
export default function App() {
  // Sol design fonts. On a load error we still render: text falls back to
  // the system font rather than leaving the app stuck on a blank screen.
  const [fontsLoaded, fontError] = useFonts({
    Archivo_700Bold, Archivo_800ExtraBold,
    IBMPlexSans_400Regular, IBMPlexSans_600SemiBold, IBMPlexSans_700Bold,
    IBMPlexMono_600SemiBold,
  });

  const [openReset, setOpenReset] = useState(false);
  const [navReady, setNavReady] = useState(false);
  useEffect(() => {
    if (!openReset || !navReady) return;
    setOpenReset(false);
    navigationRef.navigate('ResetPassword');
  }, [openReset, navReady]);

  // Driver join-link: store the token immediately (survives a cold start,
  // see src/lib/fleetInvite.ts) and,
  // if navigation is already mounted (the normal warm-app case — a
  // backgrounded/running app the driver taps the link from), jump
  // straight to a pre-filled signup instead of Welcome.
  useEffect(() => {
    const applyJoinFleetUrl = async (url: string) => {
      const token = extractJoinFleetToken(url);
      if (!token) return;
      await setPendingInviteToken(token);
      if (navigationRef.isReady()) {
        navigationRef.navigate('Auth', { role: 'driver', inviteToken: token });
      }
    };
    // Emailed password-reset link: sign in with its tokens, then ask for the
    // new password. Held until the navigator is ready on a cold start.
    const applyRecoveryUrl = async (url: string) => {
      const tokens = parseRecoveryLink(url);
      if (!tokens || !supabase) return;
      const { error } = await supabase.auth.setSession(tokens);
      if (!error) setOpenReset(true);
    };
    const open = (url: string) => { void applyJoinFleetUrl(url); void applyRecoveryUrl(url); };
    const sub = Linking.addEventListener('url', ({ url }) => open(url));
    Linking.getInitialURL().then((url) => { if (url) open(url); });
    return () => sub.remove();
  }, []);

  // Seed the sync live-user id from the stored session BEFORE any screen renders,
  // so a restored session is never mistaken for "signed out".
  const [userReady, setUserReady] = useState(!supabase);
  useEffect(() => {
    initLiveUser().finally(() => setUserReady(true));
  }, []);

  // Live session -> register the push token; notification taps open the relevant job flow.
  useEffect(() => {
    const client = supabase;
    if (!client) return;
    client.auth.getSession().then(({ data }) => { if (data.session) registerForPush(); });
    const { data: auth } = client.auth.onAuthStateChange((e, s) => {
      if (s && e === 'SIGNED_IN') registerForPush();
      if (e === 'SIGNED_OUT') {
        // Never carry one account's job or push token into the next sign-in.
        switchActiveJobTo(null);
        clearPushState();
        if (navigationRef.isReady()) navigationRef.reset({ index: 0, routes: [{ name: 'Welcome' }] });
      }
    });
    // Notifications are native-only (expo-notifications has no web listeners).
    const openNotificationJob = async (jobId: unknown) => {
      const userId = liveUserId();
      if (typeof jobId !== 'string' || !userId || !navigationRef.isReady()) return;
      const [profileResult, jobResult] = await Promise.all([
        client.from('profiles').select('role').eq('id', userId).maybeSingle(),
        client.from('jobs').select('driver_id, mechanic_id, towing_company_id, status').eq('id', jobId).maybeSingle(),
      ]);
      if (liveUserId() !== userId) return;
      if (profileResult.error || jobResult.error) {
        console.warn('push: could not resolve notification job', profileResult.error?.code ?? jobResult.error?.code ?? 'unknown');
        return;
      }
      const role = profileResult.data?.role;
      const job = jobResult.data;
      if (!job || !isAppRole(role)) return;
      const isParticipant =
        (role === 'driver' && job.driver_id === userId) ||
        (role === 'mechanic' && job.mechanic_id === userId) ||
        (role === 'towing_company' && job.towing_company_id === userId);
      if (!canOpenNotificationJob(userId, liveUserId(), isParticipant) || !navigationRef.isReady()) return;
      switchActiveJobTo(jobId);
      if (role !== 'driver') setPreviewJobId(jobId);
      navigationRef.navigate(pushRouteForJob(role, job.status));
    };
    const tap = Platform.OS === 'web' ? null : Notifications.addNotificationResponseReceivedListener((r) => {
      void openNotificationJob(r.notification.request.content.data?.jobId);
    });
    return () => { auth.subscription.unsubscribe(); tap?.remove(); };
  }, []);

  if ((!fontsLoaded && !fontError) || !userReady) return null;

  return (
    <I18nProvider>
      <NavigationContainer ref={navigationRef} onReady={() => setNavReady(true)}>
        <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }} initialRouteName="Welcome">
          <Stack.Screen name="Welcome" component={WelcomeScreen} />
          <Stack.Screen name="Auth" component={AuthScreen} />
          <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
          <Stack.Screen name="ResetPassword" component={ResetPasswordScreen} />
          <Stack.Screen name="RolePicker" component={RolePickerScreen} />
          <Stack.Screen name="Home" component={HomeScreen} />
          <Stack.Screen name="Matching" component={MatchingScreen} />
          <Stack.Screen name="Quote" component={QuoteScreen} />
          <Stack.Screen name="Tracking" component={TrackingScreen} />
          <Stack.Screen name="Chat" component={ChatScreen} />
          <Stack.Screen name="Payment" component={PaymentScreen} />
          <Stack.Screen name="Invoice" component={InvoiceScreen} />
          <Stack.Screen name="MechanicDashboard" component={MechanicDashboardScreen} />
          <Stack.Screen name="MechanicJob" component={MechanicJobScreen} />
          <Stack.Screen name="MechanicTracking" component={MechanicTrackingScreen} />
          <Stack.Screen name="TowingCompanyDashboard" component={TowingCompanyDashboardScreen} />
          <Stack.Screen name="TowingJob" component={TowingJobScreen} />
          <Stack.Screen name="FleetApproval" component={FleetApprovalScreen} />
          <Stack.Screen name="EdgeNoMechanic" component={EdgeNoMechanicScreen} />
          <Stack.Screen name="EdgeDeclined" component={EdgeDeclinedScreen} />
          <Stack.Screen name="EdgeFleetDeclined" component={EdgeFleetDeclinedScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="RepairHistory" component={RepairHistoryScreen} />
        </Stack.Navigator>
        <ToastHost />
        <StatusBar style="auto" />
      </NavigationContainer>
    </I18nProvider>
  );
}

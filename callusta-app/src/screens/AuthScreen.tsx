import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, PrimaryButton, OutlineButton, Muted } from '../components/ui';
import { IdCard } from '../components/Icon';
import { SignupDetails, useSignupDetails } from '../components/SignupDetails';
import { colors, radii } from '../theme';
import { useI18n } from '../i18n';
import { signIn, signUp } from '../lib/demoAuth';
import { supabase } from '../lib/supabase';
import { resetTo, resolveEntry, saveSignupProfile, startAccount } from '../lib/account';
import { chooseInitialRole, isGoogleConfigured, loadLiveRole, signInWithGoogle } from '../lib/googleAuth';
import { isAppRole } from '../lib/roleRoute';
import { isLiveSignupProfile } from '../lib/signupProfile';
import { setPendingInviteToken } from '../lib/fleetInvite';

type Props = NativeStackScreenProps<RootStackParamList, 'Auth'>;
type Mode = 'login' | 'signup';

export default function AuthScreen({ navigation, route }: Props) {
  const { role, inviteToken, offersTowing } = route.params;
  const { t, isRTL } = useI18n();
  const [mode, setMode] = useState<Mode>(inviteToken ? 'signup' : 'login');

  // Defensive — App.tsx's deep-link handler already persists the token
  // before navigating here, but this covers any other path that lands on
  // this screen with an inviteToken param (e.g. manual testing).
  useEffect(() => {
    if (inviteToken) setPendingInviteToken(inviteToken);
  }, [inviteToken]);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const form = useSignupDetails(role, { invited: !!inviteToken, offersTowing });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const roleLabel =
    role === 'driver' ? t('welcome.driverTitle') : role === 'mechanic' ? t('welcome.mechanicTitle') : t('welcome.towingTitle');

  // Each step below returns false when it failed; run() then shows one message.
  const run = async (step: () => Promise<boolean>) => {
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      if (!(await step())) setError((e) => e ?? t('auth.genericError'));
    } catch {
      setError(t('auth.genericError'));
    } finally {
      setLoading(false);
    }
  };

  const enter = async () => {
    const entry = await resolveEntry(t);
    if (entry) resetTo(navigation, entry);
    return !!entry;
  };

  const submitGoogle = async () => {
    const r = await signInWithGoogle();
    if (r.status === 'cancelled') return true;
    if (r.status === 'error') return false;
    if (r.status === 'ok') return enter();
    // New account: the role was already picked on Welcome.
    const entry = await startAccount(role, t, offersTowing);
    if (entry) resetTo(navigation, entry);
    return !!entry;
  };

  const finishLiveSignupProfile = async (): Promise<boolean> => {
    if (!supabase) return false;
    const { error } = await supabase.auth.updateUser({
      data: { signup_profile: null, signup_profile_completed: true },
    });
    return !error;
  };

  const submitLogin = async () => {
    if (!supabase) {
      // Demo mode — accounts live in memory (src/lib/demoAuth.ts). An unknown
      // email logs straight in as a new account for this role.
      const { error: signInError } = signIn(email.trim(), password, role);
      if (signInError) setError(t(signInError === 'roleMismatch' ? 'auth.roleMismatch' : 'auth.genericError'));
      return !signInError && enter();
    }
    const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (signInError) return false;
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError || !userData.user) return false;
    // Signed up, confirmed by email, and now signing in for the first time:
    // apply what they filled in on the sign-up form.
    const metadata = userData.user.user_metadata;
    if (metadata.signup_profile != null && metadata.signup_profile_completed !== true) {
      const saved = metadata.signup_profile;
      if (!isLiveSignupProfile(saved) || !isAppRole(metadata.role) || metadata.role !== saved.role) return false;
      const live = await loadLiveRole();
      if (live.status === 'needsRole') {
        if (!(await chooseInitialRole(saved.role))) return false;
      } else if (live.status !== 'ok' || live.role !== saved.role) return false;
      if (!(await saveSignupProfile(saved)) || !(await finishLiveSignupProfile())) return false;
    }
    return enter();
  };

  const submitSignup = async () => {
    const problem = form.problem();
    if (problem) {
      setError(t(problem));
      return false;
    }
    const profile = form.profile();
    if (!supabase) {
      const { error: signUpError } = signUp(email.trim(), password, role, name.trim());
      if (signUpError || !(await saveSignupProfile(profile))) return false;
      form.syncDemoFixtures();
      return enter();
    }
    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { role, full_name: name.trim(), signup_profile: profile, signup_profile_completed: false } },
    });
    if (signUpError || !data.user) return false;
    if (!data.session) {
      setNotice(t('auth.checkEmailBody'));
      return true;
    }
    if (!(await chooseInitialRole(role))) return false;
    if (!(await saveSignupProfile(profile)) || !(await finishLiveSignupProfile())) return false;
    return enter();
  };

  const submit = () => run(mode === 'login' ? submitLogin : submitSignup);

  const textAlign = isRTL ? ('right' as const) : ('left' as const);

  return (
    <Screen navigation={navigation}>
      <TopBar title={`${mode === 'login' ? t('auth.titleLogin') : t('auth.titleSignup')} · ${roleLabel}`} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={[styles.tabs, isRTL && styles.rowReverse]}>
            <Pressable style={[styles.tab, mode === 'login' && styles.tabActive]} onPress={() => setMode('login')}>
              <Text style={[styles.tabText, mode === 'login' && styles.tabTextActive]}>{t('auth.loginTab')}</Text>
            </Pressable>
            <Pressable style={[styles.tab, mode === 'signup' && styles.tabActive]} onPress={() => setMode('signup')}>
              <Text style={[styles.tabText, mode === 'signup' && styles.tabTextActive]}>{t('auth.signupTab')}</Text>
            </Pressable>
          </View>

          {isGoogleConfigured && (
            <>
              <OutlineButton label={t('auth.continueWithGoogle')} onPress={() => !loading && run(submitGoogle)} />
              <Muted center>{t('auth.orWithEmail')}</Muted>
            </>
          )}

          {mode === 'signup' && (
            <View style={styles.fieldWrap}>
              <Text style={[styles.label, { textAlign }]}>{t('auth.fullName')}</Text>
              <TextInput style={[styles.input, { textAlign }]} value={name} onChangeText={setName} placeholder={t('auth.fullNamePlaceholder')} placeholderTextColor={colors.line} />
            </View>
          )}

          <View style={styles.fieldWrap}>
            <Text style={[styles.label, { textAlign }]}>{t('auth.email')}</Text>
            <TextInput
              style={[styles.input, { textAlign }]}
              value={email}
              onChangeText={setEmail}
              placeholder={t('auth.emailPlaceholder')}
              placeholderTextColor={colors.line}
              autoCapitalize="none"
              keyboardType="email-address"
            />
          </View>

          <View style={styles.fieldWrap}>
            <Text style={[styles.label, { textAlign }]}>{t('auth.password')}</Text>
            <TextInput
              style={[styles.input, { textAlign }]}
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              placeholderTextColor={colors.line}
              secureTextEntry
            />
            {mode === 'login' && (
              <Pressable onPress={() => navigation.navigate('ForgotPassword', { role })}>
                <Text style={[styles.forgotLink, { textAlign: isRTL ? 'left' : 'right' }]}>
                  {t('auth.forgotPasswordLink')}
                </Text>
              </Pressable>
            )}
          </View>

          {mode === 'login' && !supabase && (
            <View style={styles.confirmBanner}>
              <Text style={styles.confirmTitle}>{t('auth.demoModeTitle')}</Text>
              <Muted>{t('auth.demoModeBody')}</Muted>
            </View>
          )}

          {inviteToken && mode === 'signup' && (
            <View style={styles.confirmBanner}>
              <Text style={styles.confirmTitle}>{t('auth.joinFleetBannerTitle')}</Text>
              <Muted>{t('auth.joinFleetBannerBody')}</Muted>
            </View>
          )}

          {mode === 'signup' && <SignupDetails form={form} />}

          <View style={{ flex: 1, minHeight: 20 }} />
          {error && <Text style={styles.error}>{error}</Text>}
          {notice && (
            <View style={styles.confirmBanner}>
              <Text style={styles.confirmTitle}>{t('auth.checkEmailTitle')}</Text>
              <Muted>{notice}</Muted>
            </View>
          )}
          <PrimaryButton
            label={loading ? '…' : mode === 'login' ? t('auth.logInBtn') : t('auth.createAccountBtn')}
            onPress={submit}
            disabled={loading || email.trim().length === 0 || password.length === 0}
          />

          {mode === 'signup' && (
            <View style={[styles.verifyNote, isRTL && styles.rowReverse]}>
              <IdCard size={16} color={colors.muted} />
              <Text style={[styles.muted, { textAlign }]}>
                {role === 'driver' ? t('auth.verifyNoteDriver') : role === 'mechanic' ? t('auth.verifyNoteMechanic') : t('auth.verifyNoteTowing')}
              </Text>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16, flexGrow: 1 },
  tabs: { flexDirection: 'row', borderWidth: 2, borderColor: colors.ink, borderRadius: radii.pill, overflow: 'hidden' },
  rowReverse: { flexDirection: 'row-reverse' },
  tab: { flex: 1, paddingVertical: 10, alignItems: 'center' },
  tabActive: { backgroundColor: colors.ink },
  tabText: { fontWeight: '700', color: colors.ink },
  tabTextActive: { color: '#fff' },
  fieldWrap: { gap: 6 },
  label: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  input: { height: 50, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', paddingHorizontal: 14, color: colors.ink, fontSize: 14 },
  muted: { color: colors.muted, fontSize: 12, flex: 1 },
  verifyNote: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  forgotLink: { color: colors.muted, fontSize: 12, fontWeight: '600', marginTop: 6 },
  error: { color: '#c0392b', fontSize: 13 },
  confirmBanner: { gap: 4, padding: 12, borderRadius: radii.md, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.panelLine },
  confirmTitle: { fontWeight: '700', color: colors.ink, fontSize: 13 },
});

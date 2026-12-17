import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, PrimaryButton, Muted } from '../components/ui';
import { SignupDetails, useSignupDetails, VehicleFields } from '../components/SignupDetails';
import { notify } from '../components/Toast';
import { colors } from '../theme';
import { useI18n } from '../i18n';
import { loadVehicle, resetTo, resolveEntry, saveSignupProfile, saveVehicle } from '../lib/account';
import { roleHome } from '../lib/roleRoute';
import { signOutCurrent } from '../lib/signOut';

type Props = NativeStackScreenProps<RootStackParamList, 'ProfileSetup'>;

// The details a Google sign-in skips, a driver without a vehicle on file, and
// "My vehicle" in Settings. Same questions as the sign-up form.
export default function ProfileSetupScreen({ navigation, route }: Props) {
  const { role, vehicleOnly, edit, offersTowing } = route.params;
  const { t } = useI18n();
  const form = useSignupDetails(role, { offersTowing });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { setVehicle } = form;
  useEffect(() => {
    if (role === 'driver') loadVehicle().then((v) => v && setVehicle(v));
  }, [role, setVehicle]);

  const save = async () => {
    const problem = form.problem();
    if (problem) return setError(t(problem));
    setError(null);
    setBusy(true);
    try {
      if (!(await (vehicleOnly ? saveVehicle(form.vehicle) : saveSignupProfile(form.profile())))) return setError(t('auth.genericError'));
      if (edit) {
        notify(t('vehicle.saved'));
        navigation.goBack();
        return;
      }
      resetTo(navigation, (await resolveEntry(t)) ?? { routes: [{ name: roleHome(role) }], jobId: null });
    } catch {
      setError(t('auth.genericError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen navigation={navigation}>
      <TopBar title={t(edit ? 'vehicle.mine' : 'vehicle.setupTitle')} onBack={edit ? () => navigation.goBack() : undefined} />
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          {!edit && <Muted>{t('vehicle.setupBody')}</Muted>}
          {vehicleOnly ? <VehicleFields value={form.vehicle} onChange={setVehicle} /> : <SignupDetails form={form} />}
          {error && <Text style={styles.error}>{error}</Text>}
          <PrimaryButton label={busy ? '…' : t('vehicle.saveBtn')} onPress={save} disabled={busy} />
          {!edit && (
            <Pressable onPress={async () => { await signOutCurrent(); navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] }); }}>
              <Text style={styles.logOut}>{t('settings.logOut')}</Text>
            </Pressable>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  error: { color: '#c0392b', fontSize: 13 },
  logOut: { textAlign: 'center', fontSize: 13, color: colors.muted, textDecorationLine: 'underline', marginTop: 8 },
});

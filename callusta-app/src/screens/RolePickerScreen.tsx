import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, PrimaryButton, Muted } from '../components/ui';
import { useI18n } from '../i18n';
import { appRoles, roleHome } from '../lib/roleRoute';
import { chooseInitialRole } from '../lib/googleAuth';
import { redeemPendingInviteIfAny } from '../lib/fleetInvite';

type Props = NativeStackScreenProps<RootStackParamList, 'RolePicker'>;

// First live sign-in: set_initial_role is one-time and enforced in the DB.
export default function RolePickerScreen({ navigation }: Props) {
  const { t } = useI18n();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const labelKey = { driver: 'welcome.driverTitle', mechanic: 'welcome.mechanicTitle', towing_company: 'welcome.towingTitle' } as const;
  const pick = async (role: (typeof appRoles)[number]) => {
    setBusy(true);
    const ok = await chooseInitialRole(role);
    setBusy(false);
    if (!ok) return setError(true);
    if (role === 'driver') await redeemPendingInviteIfAny(t);
    navigation.reset({ index: 0, routes: [{ name: roleHome(role) }] });
  };
  return (
    <Screen navigation={navigation}>
      <TopBar title={t('auth.pickRoleTitle')} />
      <View style={{ padding: 20, gap: 12 }}>
        <Muted>{t('auth.pickRoleBody')}</Muted>
        {appRoles.map((r) => (
          <PrimaryButton key={r} label={t(labelKey[r])} onPress={() => pick(r)} disabled={busy} />
        ))}
        {error && <Text style={{ color: '#b00020' }}>{t('auth.genericError')}</Text>}
      </View>
    </Screen>
  );
}

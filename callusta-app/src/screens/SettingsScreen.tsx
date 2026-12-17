import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, Card } from '../components/ui';
import { Check } from '../components/Icon';
import { colors, radii } from '../theme';
import { useI18n, languages } from '../i18n';
import { signOutCurrent } from '../lib/signOut';
import { setAssistantEnabled, useAssistantEnabled } from '../lib/assistantPref';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

export default function SettingsScreen({ navigation, route }: Props) {
  const { role } = route.params;
  const { t, lang, setLang, isRTL } = useI18n();
  const [pushOn, setPushOn] = useState(true);
  const botOn = useAssistantEnabled();

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('settings.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={[styles.sectionTitle, { textAlign: isRTL ? 'right' : 'left' }]}>{t('settings.language')}</Text>
        <Card style={{ padding: 0 }}>
          {languages.map((l, i) => (
            <Pressable
              key={l.code}
              style={[styles.row, i > 0 && styles.rowBorder, isRTL && styles.rowReverse]}
              onPress={() => setLang(l.code)}
            >
              <Text style={styles.rowText}>{l.nativeName}</Text>
              {lang === l.code && <Check size={18} color={colors.accentDark} strokeWidth={3} />}
            </Pressable>
          ))}
        </Card>

        <Text style={[styles.sectionTitle, { textAlign: isRTL ? 'right' : 'left' }]}>{t('settings.notifications')}</Text>
        <Card style={[styles.switchCard, isRTL && styles.rowReverse]}>
          <Text style={styles.rowText}>{t('settings.pushNotifications')}</Text>
          <Switch value={pushOn} onValueChange={setPushOn} trackColor={{ false: colors.line, true: colors.accent }} thumbColor="#fff" />
        </Card>

        <Card style={[styles.switchCard, isRTL && styles.rowReverse]}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rowText}>{t('bot.setting')}</Text>
            <Text style={styles.sub}>{t('bot.settingSub')}</Text>
          </View>
          <Switch value={botOn} onValueChange={setAssistantEnabled} trackColor={{ false: colors.line, true: colors.accent }} thumbColor="#fff" />
        </Card>

        <Text style={[styles.sectionTitle, { textAlign: isRTL ? 'right' : 'left' }]}>{t('settings.account')}</Text>
        {role === 'driver' && (
          <>
            <Pressable onPress={() => navigation.navigate('ProfileSetup', { role: 'driver', vehicleOnly: true, edit: true })}>
              <Card style={[styles.row, { paddingVertical: 14 }, isRTL && styles.rowReverse]}>
                <Text style={styles.rowText}>{t('vehicle.mine')}</Text>
              </Card>
            </Pressable>
            <Pressable onPress={() => navigation.navigate('RepairHistory')}>
              <Card style={[styles.row, { paddingVertical: 14 }, isRTL && styles.rowReverse]}>
                <Text style={styles.rowText}>{t('settings.repairHistory')}</Text>
              </Card>
            </Pressable>
          </>
        )}
        <Pressable onPress={() => navigation.navigate('ResetPassword')}>
          <Card style={[styles.row, { paddingVertical: 14 }, isRTL && styles.rowReverse]}>
            <Text style={styles.rowText}>{t('settings.changePassword')}</Text>
          </Card>
        </Pressable>
        <Pressable
          onPress={async () => {
            await signOutCurrent();
            navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
          }}
        >
          <Text style={styles.logOut}>{t(role === 'driver' ? 'settings.logOut' : 'mechanicDashboard.logOut')}</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 10 },
  sectionTitle: { fontWeight: '700', color: colors.ink, fontSize: 13, marginTop: 10 },
  rowReverse: { flexDirection: 'row-reverse' },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16 },
  rowBorder: { borderTopWidth: 1, borderColor: colors.panelLine, borderStyle: 'dashed' },
  sub: { fontSize: 12, color: colors.muted, marginTop: 2 },
  rowText: { fontSize: 14, color: colors.ink, fontWeight: '600' },
  switchCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logOut: { textAlign: 'center', fontSize: 13, color: colors.muted, textDecorationLine: 'underline', marginTop: 8 },
});

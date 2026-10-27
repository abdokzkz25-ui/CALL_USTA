import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen } from '../components/ui';
import { Truck, Wrench, TowTruck, Globe } from '../components/Icon';
import { colors, radii } from '../theme';
import { useI18n, languages } from '../i18n';

type Props = NativeStackScreenProps<RootStackParamList, 'Welcome'>;

export default function WelcomeScreen({ navigation }: Props) {
  const { t, lang, setLang, isRTL } = useI18n();

  return (
    <Screen navigation={navigation}>
      <View style={styles.body}>
        <View style={styles.brand}>
          <View style={styles.logoCard}>
            <Image source={require('../../assets/logo-tr.png')} style={styles.logo} resizeMode="contain" accessibilityLabel="Usta Çağır" />
          </View>
          <Text style={styles.tag}>{t('welcome.tag')}</Text>
        </View>

        <View style={styles.langRow}>
          <Globe size={14} color={colors.muted} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.langScroll}>
            {languages.map((l) => (
              <Pressable
                key={l.code}
                style={[styles.langChip, lang === l.code && styles.langChipSelected]}
                onPress={() => setLang(l.code)}
              >
                <Text style={[styles.langChipText, lang === l.code && styles.langChipTextSelected]}>{l.nativeName}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        <View style={{ flex: 1 }} />

        <Text style={[styles.prompt, isRTL && { textAlign: 'right' }]}>{t('welcome.continueAs')}</Text>

        <Pressable style={[styles.roleCard, isRTL && styles.rowReverse]} onPress={() => navigation.navigate('Auth', { role: 'driver' })}>
          <View style={styles.roleIcon}>
            <Truck />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.roleTitle, isRTL && { textAlign: 'right' }]}>{t('welcome.driverTitle')}</Text>
            <Text style={[styles.roleSub, isRTL && { textAlign: 'right' }]}>{t('welcome.driverSub')}</Text>
          </View>
        </Pressable>

        <Pressable style={[styles.roleCard, isRTL && styles.rowReverse]} onPress={() => navigation.navigate('Auth', { role: 'mechanic' })}>
          <View style={styles.roleIcon}>
            <Wrench />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.roleTitle, isRTL && { textAlign: 'right' }]}>{t('welcome.mechanicTitle')}</Text>
            <Text style={[styles.roleSub, isRTL && { textAlign: 'right' }]}>{t('welcome.mechanicSub')}</Text>
          </View>
        </Pressable>

        <Pressable style={[styles.roleCard, isRTL && styles.rowReverse]} onPress={() => navigation.navigate('Auth', { role: 'towing_company' })}>
          <View style={styles.roleIcon}>
            <TowTruck />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.roleTitle, isRTL && { textAlign: 'right' }]}>{t('welcome.towingTitle')}</Text>
            <Text style={[styles.roleSub, isRTL && { textAlign: 'right' }]}>{t('welcome.towingSub')}</Text>
          </View>
        </Pressable>

        <Text style={styles.fleetLink}>{t('welcome.fleetLink')}</Text>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: 24, paddingBottom: 30 },
  brand: { alignItems: 'center', gap: 10, paddingTop: 28 },
  logoCard: { backgroundColor: '#fff', borderRadius: radii.xl, paddingVertical: 14, paddingHorizontal: 22, borderWidth: 2, borderColor: colors.panelLine },
  logo: { width: 170, height: 155 },
  tag: { fontSize: 15, color: colors.accentDark },
  langRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16 },
  langScroll: { gap: 6 },
  langChip: { borderWidth: 1.5, borderColor: colors.panelLine, borderRadius: radii.pill, paddingVertical: 5, paddingHorizontal: 10 },
  langChipSelected: { borderColor: colors.ink, backgroundColor: colors.ink },
  langChipText: { fontSize: 11, fontWeight: '600', color: colors.muted },
  langChipTextSelected: { color: '#fff' },
  rowReverse: { flexDirection: 'row-reverse' },
  prompt: { fontSize: 13, color: colors.muted, marginBottom: 10 },
  roleCard: {
    flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18,
    borderWidth: 2.5, borderColor: colors.ink, borderRadius: radii.lg, marginBottom: 14, backgroundColor: colors.paper,
  },
  roleIcon: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' },
  roleTitle: { fontWeight: '700', fontSize: 17, color: colors.ink },
  roleSub: { color: colors.muted, fontSize: 12, marginTop: 2 },
  fleetLink: { textAlign: 'center', fontSize: 12, color: colors.muted, marginTop: 6 },
});

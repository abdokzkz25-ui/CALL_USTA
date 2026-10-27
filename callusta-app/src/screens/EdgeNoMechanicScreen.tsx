import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, PrimaryButton, OutlineButton } from '../components/ui';
import { Pin, Siren } from '../components/Icon';
import { CancelSheet } from '../components/CancelSheet';
import { RadarSweep, Ripple, Rise } from '../components/Motion';
import { notify } from '../components/Toast';
import { colors } from '../theme';
import { driverSearchRadiusKm, driverSearchRadiusExpandedKm } from '../data/fixtures';
import { jobsRepository } from '../data/jobsRepository';
import { useI18n } from '../i18n';

type Props = NativeStackScreenProps<RootStackParamList, 'EdgeNoMechanic'>;

export default function EdgeNoMechanicScreen({ navigation }: Props) {
  const { t } = useI18n();
  const [cancelOpen, setCancelOpen] = useState(false);

  const confirmCancel = async (reason: string | null) => {
    setCancelOpen(false);
    await jobsRepository.cancelJob(reason);
    notify(t('toast.requestCancelled'));
    navigation.navigate('Home');
  };

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('edgeNoMechanic.title')} onBack={() => navigation.goBack()} />
      <View style={styles.body}>
        <Rise style={styles.radar}>
          <View style={styles.radarClip}><RadarSweep size={160} /></View>
          <View style={[styles.ring, { width: 160, height: 160 }]} />
          <View style={[styles.ring, { width: 110, height: 110 }]} />
          <View style={[styles.ring, { width: 60, height: 60 }]} />
          <Ripple size={40} count={2} duration={2200} scaleTo={2.6} borderWidth={2} />
          <Pin size={26} />
        </Rise>
        <Rise i={1}><Text style={styles.headline}>{t('edgeNoMechanic.headline', { radius: driverSearchRadiusKm })}</Text></Rise>
        <Rise i={2}><Text style={styles.muted}>{t('edgeNoMechanic.note')}</Text></Rise>

        <Rise i={3} style={styles.actions}>
          <PrimaryButton
            label={t('edgeNoMechanic.expandSearch', { radius: driverSearchRadiusExpandedKm })}
            onPress={() => navigation.navigate('Matching')}
          />
          <OutlineButton onPress={() => {}}>
            <Siren size={18} color={colors.ink} />
            <Text style={styles.outlineText}>{t('edgeNoMechanic.sosPartner')}</Text>
          </OutlineButton>
          <OutlineButton label={t('edgeNoMechanic.notifyMe')} onPress={() => navigation.navigate('Home')} />
        </Rise>

        <Text style={styles.cancel} onPress={() => setCancelOpen(true)}>{t('edgeNoMechanic.cancelRequest')}</Text>
      </View>
      <CancelSheet visible={cancelOpen} stage="searching" onConfirm={confirmCancel} onDismiss={() => setCancelOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1, paddingHorizontal: 20, paddingBottom: 30, alignItems: 'center', gap: 14 },
  radar: { width: 160, height: 160, alignItems: 'center', justifyContent: 'center', marginVertical: 12 },
  radarClip: { position: 'absolute', width: 160, height: 160, borderRadius: 80, overflow: 'hidden' },
  ring: { position: 'absolute', borderRadius: 999, borderWidth: 2.5, borderColor: colors.line, borderStyle: 'dashed' },
  headline: { fontWeight: '700', fontSize: 16, color: colors.ink, textAlign: 'center' },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  actions: { width: '100%', gap: 10, marginTop: 8 },
  outlineText: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  cancel: { marginTop: 'auto', color: colors.muted, fontSize: 13, textDecorationLine: 'underline' },
});

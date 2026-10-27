import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar } from '../components/ui';
import { PulseDot } from '../components/PulseDot';
import { Rise } from '../components/Motion';
import { CancelSheet } from '../components/CancelSheet';
import { notify } from '../components/Toast';
import { colors, radii } from '../theme';
import { mechanics } from '../data/fixtures';
import { jobsRepository } from '../data/jobsRepository';
import { useI18n } from '../i18n';

type Props = NativeStackScreenProps<RootStackParamList, 'EdgeDeclined'>;

export default function EdgeDeclinedScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [declined, ...rest] = mechanics; // "Mike's" declines; the others are the re-match candidates

  const confirmCancel = async (reason: string | null) => {
    setCancelOpen(false);
    await jobsRepository.cancelJob(reason);
    notify(t('toast.requestCancelled'));
    navigation.navigate('Home');
  };

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('edgeDeclined.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Rise style={styles.banner}>
          <Text style={styles.bannerText}>{t('edgeDeclined.banner', { name: declined.name })}</Text>
        </Rise>

        <Rise i={1} style={[styles.mechCard, isRTL && styles.rowReverse]}>
          <View style={styles.avatar} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.mechName, styles.strike]}>{declined.name}</Text>
            <Text style={styles.muted}>{t('edgeDeclined.declinedReassigning')}</Text>
          </View>
        </Rise>

        <View style={[styles.searchRow, isRTL && styles.rowReverse]}>
          <PulseDot />
          <Text style={styles.muted}>{t('edgeDeclined.searching')}</Text>
        </View>

        {rest.map((m, i) => (
          // Re-match candidates slide in after a beat, like the wireframe.
          <Rise key={m.id} i={i} delay={1200} x={isRTL ? -28 : 28} y={0} style={[styles.mechCard, i === 0 && styles.mechCardNew, isRTL && styles.rowReverse]}>
            <View style={styles.avatar} />
            <View style={{ flex: 1 }}>
              <Text style={styles.mechName}>{m.name}</Text>
              <Text style={styles.muted}>★ {m.rating} · {m.specialty} · {t('common.etaMin', { min: m.etaMin - 2 })}</Text>
            </View>
          </Rise>
        ))}

        <View style={{ flex: 1 }} />
        <Text style={styles.cancel} onPress={() => setCancelOpen(true)}>{t('edgeDeclined.cancelRequest')}</Text>
      </ScrollView>
      <CancelSheet visible={cancelOpen} stage="searching" onConfirm={confirmCancel} onDismiss={() => setCancelOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 14 },
  rowReverse: { flexDirection: 'row-reverse' },
  banner: { borderWidth: 2, borderColor: colors.ink, borderRadius: radii.md, backgroundColor: '#fdeee0', padding: 14 },
  bannerText: { fontSize: 13, color: colors.ink },
  mechCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.lg, opacity: 0.55 },
  mechCardNew: { opacity: 1, borderColor: colors.ink, backgroundColor: colors.panel },
  avatar: { width: 40, height: 40, borderRadius: 10, borderWidth: 2, borderColor: colors.line, borderStyle: 'dashed', backgroundColor: '#fff' },
  mechName: { fontWeight: '700', color: colors.ink },
  strike: { textDecorationLine: 'line-through' },
  muted: { color: colors.muted, fontSize: 13 },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: 8, justifyContent: 'center' },
  cancel: { textAlign: 'center', color: colors.muted, fontSize: 13, textDecorationLine: 'underline' },
});

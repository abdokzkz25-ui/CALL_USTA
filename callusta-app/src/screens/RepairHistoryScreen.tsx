import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, Card } from '../components/ui';
import { Star } from '../components/Icon';
import { colors } from '../theme';
import type { FinishedJob } from '../data/fixtures';
import { finishedJobTitle } from '../data/issues';
import { jobsRepository } from '../data/jobsRepository';
import { notify } from '../components/Toast';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';

type Props = NativeStackScreenProps<RootStackParamList, 'RepairHistory'>;

const methodI18nKey: Record<string, string> = {
  cash: 'repairHistory.methodCash',
  fleet: 'repairHistory.methodFleet',
};

export default function RepairHistoryScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [history, setHistory] = useState<FinishedJob[] | null>(null);
  useEffect(() => {
    jobsRepository.listHistory().then(setHistory).catch(() => { setHistory([]); notify(t('auth.genericError')); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Company drivers do not pay, so a fleet bill is not their spending.
  const totalSpent = (history ?? []).reduce((sum, r) => sum + (r.method === 'cash' ? r.total : 0), 0);
  const textAlign = isRTL ? ('right' as const) : ('left' as const);

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('repairHistory.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.statsRow, isRTL && styles.rowReverse]}>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{history?.length ?? '—'}</Text>
            <Text style={styles.muted}>{t('repairHistory.totalRepairs')}</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{history ? formatTRY(totalSpent) : '—'}</Text>
            <Text style={styles.muted}>{t('repairHistory.totalSpent')}</Text>
          </Card>
        </View>

        {!history ? (
          <ActivityIndicator color={colors.accentDark} />
        ) : history.length === 0 ? (
          <Text style={[styles.muted, { textAlign: 'center' }]}>{t('repairHistory.empty')}</Text>
        ) : (
          <Card style={{ padding: 0 }}>
            {history.map((r, i) => (
              <View key={r.id} style={[styles.row, i > 0 && styles.rowBorder]}>
                <View style={[styles.rowTop, isRTL && styles.rowReverse]}>
                  <Text style={styles.mechanicName}>{r.mechanicName || t(r.isTow ? 'towingDashboard.defaultName' : 'tracking.yourMechanic')}</Text>
                  {r.rating != null && (
                    <View style={[styles.stars, isRTL && styles.rowReverse]}>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} size={11} filled={n <= r.rating!} color={n <= r.rating! ? colors.accentDark : colors.line} />
                      ))}
                    </View>
                  )}
                </View>
                <Text style={[styles.issue, { textAlign }]}>{finishedJobTitle(t, r)}</Text>
                <View style={[styles.rowBottom, isRTL && styles.rowReverse]}>
                  <Text style={styles.muted}>{r.date} · {t(methodI18nKey[r.method])}</Text>
                  <Text style={styles.total}>{formatTRY(r.total)}</Text>
                </View>
              </View>
            ))}
          </Card>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  rowReverse: { flexDirection: 'row-reverse' },
  statsRow: { flexDirection: 'row', gap: 10 },
  statCard: { flex: 1, alignItems: 'center', gap: 2 },
  statValue: { fontSize: 18, fontWeight: '700', color: colors.ink },
  muted: { color: colors.muted, fontSize: 12 },
  row: { paddingVertical: 12, paddingHorizontal: 16, gap: 4 },
  rowBorder: { borderTopWidth: 1, borderColor: colors.panelLine, borderStyle: 'dashed' },
  rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  mechanicName: { fontWeight: '700', color: colors.ink, fontSize: 14 },
  stars: { flexDirection: 'row', gap: 2 },
  issue: { fontSize: 13, color: colors.ink },
  rowBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 },
  total: { fontWeight: '700', color: colors.accentDark, fontSize: 14 },
});

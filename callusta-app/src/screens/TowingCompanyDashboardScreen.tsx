import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, Card, PrimaryButton, LangButton } from '../components/ui';
import { Gear, Bolt } from '../components/Icon';
import { colors } from '../theme';
import { towingCompanyRepository, setPreviewJobId, OpenPoolJob } from '../data/jobsRepository';
import { vehicleLabel } from '../lib/vehicle';
import { notify } from '../components/Toast';
import { signOutCurrent } from '../lib/signOut';
import { useI18n } from '../i18n';

// §7's new role (docs/callusta-complete-job-workflow.md) — deliberately
// smaller than MechanicDashboardScreen: no location ping/radius filter
// yet (no migration-0008 equivalent for towing companies, §19), and the
// pool is tow-only + tow_and_repair-fallback jobs, not every open repair.
type Props = NativeStackScreenProps<RootStackParamList, 'TowingCompanyDashboard'>;
const POOL_POLL_MS = 4000;

export default function TowingCompanyDashboardScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [available, setAvailable] = useState(false);
  const [name, setName] = useState('');
  const [openPool, setOpenPool] = useState<OpenPoolJob[]>([]);

  useEffect(() => {
    towingCompanyRepository.getMyProfile().then((me) => {
      if (!me) return;
      setName(me.name || t('towingDashboard.defaultName'));
      setAvailable(me.availability);
    }).catch(() => notify(t('auth.genericError')));
  }, []);

  const refreshPool = useCallback(async () => {
    setOpenPool(await towingCompanyRepository.listOpenTowPool());
  }, []);

  useEffect(() => {
    if (!available) {
      setOpenPool([]);
      return;
    }
    let stopped = false;
    const poll = async () => {
      const pool = await towingCompanyRepository.listOpenTowPool();
      if (!stopped) setOpenPool(pool);
    };
    poll();
    const id = setInterval(poll, POOL_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [available]);

  const toggleAvailable = async (value: boolean) => {
    setAvailable(value);
    await towingCompanyRepository.setAvailability(value);
    if (value) refreshPool();
  };

  const openJob = (jobId: string) => {
    setPreviewJobId(jobId);
    navigation.navigate('TowingJob');
  };

  return (
    <Screen navigation={navigation}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.header, isRTL && styles.rowReverse]}>
          <Text style={styles.name}>{name}</Text>
          <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6 }}>
            <LangButton />
            <Pressable style={styles.gearBtn} onPress={() => navigation.navigate('Settings', { role: 'towing_company' })} hitSlop={10}>
              <Gear size={18} color={colors.muted} />
            </Pressable>
          </View>
        </View>

        <Card style={[styles.availCard, isRTL && styles.rowReverse]}>
          <View>
            <Text style={styles.availLabel}>{available ? t('towingDashboard.available') : t('towingDashboard.offline')}</Text>
            <Text style={styles.muted}>{available ? t('towingDashboard.availableSub') : t('towingDashboard.offlineSub')}</Text>
          </View>
          <Switch value={available} onValueChange={toggleAvailable} trackColor={{ false: colors.line, true: colors.accent }} thumbColor="#fff" />
        </Card>

        <Text style={styles.sectionTitle}>{t('towingDashboard.openRequests')}</Text>
        {!available ? (
          <Card>
            <Text style={styles.muted}>{t('towingDashboard.goAvailableNote')}</Text>
          </Card>
        ) : openPool.length === 0 ? (
          <Card>
            <Text style={styles.muted}>{t('towingDashboard.noneNote')}</Text>
          </Card>
        ) : (
          <Card>
            {openPool.map((job, i) => {
              return (
                <Pressable
                  key={job.id}
                  style={[styles.poolRow, i > 0 && styles.poolRowBorder, isRTL && styles.rowReverse]}
                  onPress={() => openJob(job.id)}
                >
                  <Bolt size={18} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.payJob}>
                      {job.request_type === 'tow_only' ? t('towingDashboard.towOnlyTag') : t('towingDashboard.towAndRepairTag')}
                    </Text>
                    {job.vehicle && <Text style={styles.mutedSmall}>{vehicleLabel(job.vehicle, t)}</Text>}
                    {job.blocking_traffic && <Text style={styles.mutedSmall}>⚠ {t('towingDashboard.blockingTraffic')}</Text>}
                  </View>
                </Pressable>
              );
            })}
          </Card>
        )}

        <View style={{ flex: 1 }} />
        <PrimaryButton label={t('towingDashboard.refresh')} onPress={refreshPool} />
        <Pressable onPress={async () => { await signOutCurrent(); navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] }); }}>
          <Text style={styles.logout}>{t('towingDashboard.logOut')}</Text>
        </Pressable>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 40, gap: 16 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  rowReverse: { flexDirection: 'row-reverse' },
  gearBtn: { padding: 6 },
  name: { fontSize: 19, fontWeight: '700', color: colors.ink },
  muted: { color: colors.muted, fontSize: 12 },
  mutedSmall: { color: colors.muted, fontSize: 11 },
  availCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  availLabel: { fontWeight: '700', fontSize: 15, color: colors.ink },
  sectionTitle: { fontWeight: '700', color: colors.ink, fontSize: 15 },
  poolRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 },
  poolRowBorder: { borderTopWidth: 1, borderColor: colors.panelLine, borderStyle: 'dashed' },
  payJob: { color: colors.ink, fontWeight: '600', fontSize: 13 },
  logout: { textAlign: 'center', fontSize: 12, color: colors.muted, textDecorationLine: 'underline' },
});

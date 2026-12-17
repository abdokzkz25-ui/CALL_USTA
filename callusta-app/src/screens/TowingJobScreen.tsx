import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, Card, PrimaryButton, OutlineButton, TopBar } from '../components/ui';
import { Bolt, Pin, Check } from '../components/Icon';
import { JobFacts } from '../components/JobFacts';
import { colors, radii } from '../theme';
import { describeIssue } from '../data/issues';
import { towingCompanyRepository, getPreviewJobId, JobRow } from '../data/jobsRepository';
import { haversineKm, estimateEtaMin } from '../lib/geo';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';

// §7.2/§7.3 (docs/callusta-complete-job-workflow.md) — a tow job is claim +
// firm price in one step (no range, no on-site assessment), then a wait
// for approval identical in shape to the driver-side FleetApprovalScreen
// (independent driver self-approves via the existing acceptQuote/
// declineQuote on their own screens; a fleet job routes to the manager),
// then transport, then done. Deliberately one screen, not three, since
// there's no assessment stage to justify MechanicJob/MechanicTracking's split.
type Stage = 'loading' | 'request' | 'quote_form' | 'awaiting_approval' | 'declined' | 'transporting' | 'completed';
type Props = NativeStackScreenProps<RootStackParamList, 'TowingJob'>;
const POLL_MS = 2500;

export default function TowingJobScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [job, setJob] = useState<JobRow | null>(null);
  const [stage, setStage] = useState<Stage>('loading');
  const [price, setPrice] = useState('3500');
  const [claiming, setClaiming] = useState(false);
  const [total, setTotal] = useState<number | null>(null);
  const [declineReason, setDeclineReason] = useState<string | null>(null);
  const stageRef = useRef<Stage>('loading');
  stageRef.current = stage;

  useEffect(() => {
    const previewId = getPreviewJobId();
    if (!previewId) {
      setStage('request');
      return;
    }
    towingCompanyRepository.getPreviewJob(previewId).then((j) => {
      setJob(j);
      if (j?.status === 'cancelled') {
        setDeclineReason(j.fleet_decision_reason || j.cancel_reason || t('towingJob.declinedGeneric'));
        setStage('declined');
      } else if (j?.status === 'completed') {
        setStage('completed');
      } else if (j?.status === 'accepted' || j?.status === 'repairing') {
        towingCompanyRepository.getSubmittedQuoteTotal().then(setTotal);
        setStage('transporting');
      } else if (j?.status === 'quoted' || j?.status === 'tow_pending_fleet_approval') {
        towingCompanyRepository.getSubmittedQuoteTotal().then(setTotal);
        setStage('awaiting_approval');
      } else {
        setStage('request');
      }
    });
  }, [t]);

  const issue = job
    ? describeIssue(t, job.category, job.subcategory, job.description ?? '')
    : { summary: t('towingJob.genericIssue'), note: '' };

  const sendQuote = async () => {
    const previewId = getPreviewJobId();
    const amount = Number(price);
    if (!previewId || claiming || !amount) return;
    setClaiming(true);
    const claimed = await towingCompanyRepository.claimAndQuoteJob(previewId, [{ key: 'tow', amount }], amount);
    setClaiming(false);
    if (!claimed) {
      Alert.alert(t('towingJob.alreadyTakenTitle'), t('towingJob.alreadyTakenBody'));
      navigation.navigate('TowingCompanyDashboard');
      return;
    }
    setTotal(amount);
    setStage('awaiting_approval');
  };

  // Same polling pattern as MechanicJobScreen's awaiting_range and the
  // driver-side FleetApprovalScreen — no Realtime subscription confirmed
  // on these tables yet, so polling is the established pattern throughout
  // this project rather than something new introduced here.
  useEffect(() => {
    if (stage !== 'awaiting_approval') return;
    let stopped = false;
    const poll = async () => {
      const j = await towingCompanyRepository.getJob();
      if (stopped || stageRef.current !== 'awaiting_approval') return;
      if (j?.status === 'accepted') {
        setStage('transporting');
      } else if (j?.status === 'cancelled') {
        setDeclineReason(j.fleet_decision_reason || j.cancel_reason || t('towingJob.declinedGeneric'));
        setStage('declined');
      }
    };
    poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const advance = async () => {
    if (stage === 'transporting') {
      await towingCompanyRepository.advanceToTransporting();
      await towingCompanyRepository.completeJob();
      setStage('completed');
    }
  };

  if (stage === 'loading') {
    return (
      <Screen navigation={navigation}>
        <View style={styles.center} />
      </Screen>
    );
  }

  if (stage === 'completed') {
    return (
      <Screen navigation={navigation}>
        <ScrollView contentContainerStyle={styles.doneScroll}>
          <View style={styles.doneIcon}>
            <Check size={30} color="#fff" />
          </View>
          <Text style={styles.doneTitle}>{t('towingJob.completedTitle')}</Text>
          <Card>
            <View style={[styles.line, isRTL && styles.rowReverse]}>
              <Text style={styles.lineText}>{t('towingJob.earned')}</Text>
              <Text style={styles.lineTextBold}>{formatTRY(total ?? 0)}</Text>
            </View>
            <Text style={styles.muted}>{t(job?.fleet_id ? 'towingJob.fleetNote' : 'towingJob.cashNote')}</Text>
          </Card>
          <PrimaryButton label={t('towingJob.backToDashboard')} onPress={() => navigation.replace('TowingCompanyDashboard')} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('towingJob.title')} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card>
          <View style={[styles.row, isRTL && styles.rowReverse]}>
            <Bolt size={20} />
            <Text style={styles.issueTitle}>
              {job?.request_type === 'tow_only' ? t('towingJob.towOnlyTag') : t('towingJob.towAndRepairTag')}
            </Text>
          </View>
          {job?.blocking_traffic && (
            <View style={[styles.row, isRTL && styles.rowReverse, { marginTop: 10 }]}>
              <Pin size={18} />
              <Text style={styles.muted}>⚠ {t('towingJob.blockingTraffic')}</Text>
            </View>
          )}
          <JobFacts job={job} claimed={stage === 'awaiting_approval' || stage === 'transporting'} />
        </Card>

        {stage === 'request' && (
          <View style={[styles.actionsRow, isRTL && styles.rowReverse]}>
            <View style={{ flex: 1 }}>
              <OutlineButton label={t('towingJob.decline')} onPress={() => navigation.navigate('TowingCompanyDashboard')} />
            </View>
            <View style={{ flex: 1 }}>
              <PrimaryButton label={t('towingJob.accept')} onPress={() => setStage('quote_form')} />
            </View>
          </View>
        )}

        {(stage === 'request' || stage === 'quote_form') && job && (
          <Card>
            <Text style={styles.formTitle}>{t('common.route')}</Text>
            <Text style={styles.muted}>{t('common.pickup', { location: job.lat != null ? `${job.lat.toFixed(3)}, ${job.lng!.toFixed(3)}` : t('common.unknown') })}</Text>
            <Text style={styles.muted}>{t('common.dropoff', { address: job.dropoff_address || t('common.notSpecified') })}</Text>
            {job.lat != null && job.lng != null && job.dropoff_lat != null && job.dropoff_lng != null ? (
              (() => {
                const km = haversineKm({ latitude: job.lat, longitude: job.lng }, { latitude: job.dropoff_lat, longitude: job.dropoff_lng });
                return (
                  <Text style={styles.mutedSmallBold}>
                    {t('common.routeEstimate', { km: Math.round(km), min: estimateEtaMin(km) })}
                  </Text>
                );
              })()
            ) : (
              <Text style={styles.mutedSmallBold}>{t('common.noDistance')}</Text>
            )}
          </Card>
        )}

        {stage === 'quote_form' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('towingJob.priceFormTitle')}</Text>
            <Text style={styles.muted}>{t('towingJob.priceFormNote')}</Text>
            <View style={styles.field}>
              <Text style={styles.fieldPrefix}>₺</Text>
              <TextInput
                style={styles.fieldInput}
                value={price}
                onChangeText={setPrice}
                keyboardType="number-pad"
                placeholder="3500"
                placeholderTextColor={colors.line}
              />
            </View>
            <PrimaryButton label={claiming ? '…' : t('towingJob.sendPrice')} onPress={sendQuote} disabled={claiming || !price} />
          </View>
        )}

        {stage === 'awaiting_approval' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('towingJob.awaitingTitle')}</Text>
            <Text style={styles.muted}>{t('towingJob.awaitingNote', { amount: formatTRY(total ?? 0) })}</Text>
          </View>
        )}

        {stage === 'declined' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{declineReason}</Text>
            <PrimaryButton label={t('towingJob.backToDashboard')} onPress={() => navigation.replace('TowingCompanyDashboard')} />
          </View>
        )}

        {stage === 'transporting' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('towingJob.transportingTitle')}</Text>
            <Text style={styles.muted}>{t('towingJob.transportingNote')}</Text>
            <PrimaryButton label={t('towingJob.markDelivered')} onPress={advance} />
          </View>
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1 },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowReverse: { flexDirection: 'row-reverse' },
  issueTitle: { fontWeight: '700', color: colors.ink },
  muted: { color: colors.muted, fontSize: 13 },
  mutedSmallBold: { color: colors.ink, fontSize: 12, fontWeight: '700', marginTop: 4 },
  actionsRow: { flexDirection: 'row', gap: 10 },
  stageCard: { borderTopWidth: 2, borderColor: colors.panelLine, paddingTop: 16, gap: 10 },
  formTitle: { fontWeight: '700', color: colors.ink },
  field: { height: 52, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 4 },
  fieldPrefix: { color: colors.muted },
  fieldInput: { flex: 1, color: colors.ink, fontWeight: '600', fontSize: 15 },
  doneScroll: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 40, gap: 16 },
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  doneTitle: { textAlign: 'center', fontWeight: '700', fontSize: 18, color: colors.ink },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  lineText: { fontSize: 14, color: colors.ink },
  lineTextBold: { fontSize: 15, fontWeight: '700', color: colors.ink },
});

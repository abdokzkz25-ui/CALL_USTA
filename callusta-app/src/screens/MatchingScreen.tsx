import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, PrimaryButton, OutlineButton } from '../components/ui';
import { PulseDot } from '../components/PulseDot';
import { RadarSweep, Ripple, Rise } from '../components/Motion';
import { DemoMap } from '../components/DemoMap';
import { CancelSheet } from '../components/CancelSheet';
import { notify } from '../components/Toast';
import { colors, radii } from '../theme';
import { jobsRepository, MatchedProvider, JobRow, isFleetPendingOverdue, TOW_POOL_TIMEOUT_MS } from '../data/jobsRepository';
import { driverCoord, driverSearchRadiusKm, driverAccount } from '../data/fixtures';
import { haversineKm, estimateEtaMin } from '../lib/geo';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';

type Props = NativeStackScreenProps<RootStackParamList, 'Matching'>;

// Real broadcast pool (SAD ADR-5: nearest-available, first-accept) — this
// is no longer a driver-picked list of 2-3 fixture mechanics with fake
// ETAs. Mechanic position (migration 0008) is real once they've pinged at
// least once — re-fetched every poll tick, not just on first match, so
// the pin/ETA actually move rather than freezing at the moment of match.
//
// ADR-10 range gate: once a mechanic claims, they've also disclosed a
// price range + reasoning in the same step — the driver reviews and
// accepts/declines it here before the mechanic is cleared to travel.
// Only once accepted does this screen move on to Quote (which itself
// polls for the later, firm, on-site price).
const POLL_MS = 2500;

export default function MatchingScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [mechanic, setMechanic] = useState<MatchedProvider | null>(null);
  const [job, setJob] = useState<JobRow | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [fleetDeclineReason, setFleetDeclineReason] = useState<string | null>(null);
  const [escalating, setEscalating] = useState(false);
  const [justEscalated, setJustEscalated] = useState(false);
  const navigatedRef = useRef(false);
  const notifiedRef = useRef(false);

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      const j = await jobsRepository.getJob();
      if (stopped || !j || navigatedRef.current) return;
      // §13 — a fleet manager declining the range lands here as a real
      // cancellation, same status a driver's own decline uses, told apart
      // by cancelled_by. Everything else about a cancelled job (mechanic
      // backed out, etc.) is unchanged from before this pass.
      if (j.status === 'cancelled') {
        setJob(j);
        if (j.cancelled_by === 'fleet_manager') {
          setFleetDeclineReason(
            j.fleet_decision_reason || j.cancel_reason || t('fleetApproval.declinedGeneric', { fleet: driverAccount.fleetName || t('common.yourFleetLower') })
          );
        }
        return;
      }
      setJob(j);
      // ADR-12/§7.2/§7.3/§23 — same self-service shape as the fleet-
      // escalation clock: nothing server-side ever notices a dispatch
      // pool has gone cold, so whichever screen is open (this one) is
      // what releases a stale tow job to its fallback. A no-op once the
      // job is claimed or already released, so this is safe to call on
      // every tick rather than gating the call site itself.
      if (!j.mechanic_id && !j.towing_company_id && (j.request_type === 'tow_and_repair' || j.request_type === 'tow_only')) {
        await jobsRepository.releaseTowJobToFallbackIfStale(j);
      }
      if (j.mechanic_id || j.towing_company_id) {
        const matched = await jobsRepository.getMatchedProvider();
        if (stopped) return;
        setMechanic(matched);
        if (!notifiedRef.current) {
          notifiedRef.current = true;
          notify(t('toast.mechanicsFound'));
        }
      }
      // §7.2/§7.3 — a tow job has no range stage at all (claim + firm
      // price happen in one atomic step, §7's whole reasoning being that
      // a tow fee isn't diagnostic) — it goes straight from 'requested' to
      // 'quoted'/'tow_pending_fleet_approval', which this screen has
      // nothing to show for. Hand off to Quote the same way acceptRange()
      // does for a repair job, just without a driver action triggering it.
      if (j.request_type !== 'repair' && (j.status === 'quoted' || j.status === 'tow_pending_fleet_approval') && !navigatedRef.current) {
        navigatedRef.current = true;
        navigation.navigate('Quote');
      }
    };
    poll();
    const id = setInterval(poll, POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const acceptRange = async () => {
    if (accepting) return;
    setAccepting(true);
    try {
      await jobsRepository.acceptRange();
      navigatedRef.current = true;
      navigation.navigate('Quote');
    } finally {
      setAccepting(false);
    }
  };

  const confirmCancel = async (reason: string | null) => {
    setCancelOpen(false);
    // Range not yet accepted (or no mechanic yet) — either way nothing is
    // owed on either side (docs/callusta-pricing-cancellation-dispute-policy.md §4).
    // §14 — range_pending_fleet_approval gets the same "nothing owed"
    // treatment as range_proposed; the driver can still back out of their
    // own request while a fleet manager's decision is pending.
    if (job?.status === 'range_proposed') {
      await jobsRepository.declineRange(reason);
    } else {
      await jobsRepository.cancelJob(reason);
    }
    notify(t('toast.requestCancelled'));
    navigation.navigate('Home');
  };

  const escalate = async () => {
    if (escalating) return;
    setEscalating(true);
    try {
      await jobsRepository.escalateFleetApproval();
      setJustEscalated(true);
    } finally {
      setEscalating(false);
    }
  };

  const showingRange = job?.status === 'range_proposed' && job.price_range_min != null;
  // §13 — a fleet-sponsored job's range is decided by the fleet manager in
  // callusta-backoffice, not by the driver's own accept/decline here.
  const showingFleetPendingRange = job?.status === 'range_pending_fleet_approval' && job.price_range_min != null;
  // §23 — silent clock, computed client-side; no server reminder pushes this.
  const overdue = showingFleetPendingRange && isFleetPendingOverdue(job!.fleet_pending_since);
  // ADR-12/§7.2/§23 — nobody in either tow-only pool (towing companies,
  // then towing-capable mechanics) ever claimed it. The app has no
  // physical-rescue capability beyond dispatching a listed provider — the
  // only honest next step is pointing the driver at a mobile mechanic
  // instead, not a fake "still searching" spinner forever.
  const towDeadEnd =
    job?.status === 'requested' &&
    job.request_type === 'tow_only' &&
    job.released_to_towing_mechanics &&
    !job.mechanic_id &&
    !job.towing_company_id &&
    Date.now() - new Date(job.created_at).getTime() > 2 * TOW_POOL_TIMEOUT_MS;

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('matching.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Rise style={[styles.searchRow, isRTL && styles.rowReverse]}>
          <PulseDot />
          <Text style={styles.muted}>{t('matching.searching', { radius: driverSearchRadiusKm })}</Text>
        </Rise>

        <Rise i={1} style={styles.mapClip}>
          <DemoMap
            pins={[
              { id: 'you', coord: driverCoord, label: t('common.you'), kind: 'you' },
              ...(mechanic?.coord ? [{ id: 'mechanic', coord: mechanic.coord, label: mechanic.name.split(' ')[0], kind: 'mechanic' as const }] : []),
            ]}
          />
          {!mechanic && (
            <>
              <RadarSweep size={420} />
              <Ripple size={40} color={colors.ink} count={2} duration={2400} scaleTo={5} borderWidth={1.5} />
            </>
          )}
        </Rise>

        {mechanic ? (
          <Rise x={isRTL ? -28 : 28} y={0} style={[styles.mechCard, styles.mechCardTop, isRTL && styles.rowReverse]}>
            <View style={styles.avatar} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.mechName, isRTL && styles.textRight]}>{mechanic.name}</Text>
              <Text style={[styles.muted, isRTL && styles.textRight]}>
                {mechanic.rating != null ? `★ ${mechanic.rating} · ` : ''}
                {mechanic.specialty}
                {mechanic.coord ? ` · ${t('common.etaMin', { min: estimateEtaMin(haversineKm(driverCoord, mechanic.coord)) })}` : ''}
              </Text>
            </View>
          </Rise>
        ) : (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={colors.accentDark} />
            <Text style={styles.muted}>{t('matching.contacting')}</Text>
          </View>
        )}

        {showingRange && (
          <Rise i={1} style={styles.rangeCard}>
            <Text style={styles.rangeTitle}>{t('matching.estimatedRange', { min: formatTRY(job!.price_range_min!), max: formatTRY(job!.price_range_max!) })}</Text>
            <Text style={styles.muted}>{job!.range_comment}</Text>
            <Text style={styles.mutedSmall}>
              {t('matching.rangeNote')}
            </Text>
            <View style={[styles.actionsRow, isRTL && styles.rowReverse]}>
              <View style={{ flex: 1 }}>
                <OutlineButton label={t('matching.declineRange')} onPress={() => setCancelOpen(true)} />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton label={accepting ? '…' : t('matching.acceptRange')} onPress={acceptRange} disabled={accepting} />
              </View>
            </View>
          </Rise>
        )}

        {showingFleetPendingRange && (
          <Rise i={1} style={styles.rangeCard}>
            <Text style={styles.rangeTitle}>{t('matching.estimatedRange', { min: formatTRY(job!.price_range_min!), max: formatTRY(job!.price_range_max!) })}</Text>
            <Text style={styles.muted}>{job!.range_comment}</Text>
            {!overdue ? (
              <View style={[styles.waitingRow, isRTL && styles.rowReverse]}>
                <PulseDot />
                <Text style={styles.mutedSmall}>{t('matching.fleetRangePending')}</Text>
                <ActivityIndicator color={colors.accentDark} />
              </View>
            ) : (
              <>
                <Text style={styles.mutedSmall}>{t('matching.fleetOverdueNote')}</Text>
                <PrimaryButton
                  label={justEscalated ? t('matching.fleetNotified') : escalating ? '…' : t('matching.notifyAgain')}
                  onPress={escalate}
                  disabled={escalating || justEscalated}
                />
              </>
            )}
          </Rise>
        )}

        {fleetDeclineReason && (
          <View style={styles.rangeCard}>
            <Text style={styles.rangeTitle}>{fleetDeclineReason}</Text>
            <PrimaryButton label={t('fleetApproval.declinedDoneBtn')} onPress={() => navigation.navigate('Home')} />
          </View>
        )}

        {towDeadEnd && (
          <View style={styles.rangeCard}>
            <Text style={styles.rangeTitle}>{t('matching.towDeadEndTitle')}</Text>
            <Text style={styles.muted}>
              {t('matching.towDeadEndBody')}
            </Text>
            <PrimaryButton label={t('matching.cancelThisRequest')} onPress={() => setCancelOpen(true)} />
          </View>
        )}

        <View style={{ flex: 1 }} />
        {!showingRange && !showingFleetPendingRange && !fleetDeclineReason && !towDeadEnd && (
          <Text style={styles.cancel} onPress={() => setCancelOpen(true)}>{t('matching.cancelRequest')}</Text>
        )}
      </ScrollView>
      <CancelSheet visible={cancelOpen} stage="searching" onConfirm={confirmCancel} onDismiss={() => setCancelOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  searchRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, alignItems: 'center' },
  rowReverse: { flexDirection: 'row-reverse' },
  textRight: { textAlign: 'right' },
  muted: { color: colors.muted, fontSize: 13 },
  mutedSmall: { color: colors.muted, fontSize: 11 },
  mapClip: { borderRadius: radii.lg, overflow: 'hidden' },
  loadingRow: { flexDirection: 'row', gap: 10, justifyContent: 'center', paddingVertical: 20 },
  mechCard: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.lg },
  mechCardTop: { borderColor: colors.ink, backgroundColor: colors.panel },
  avatar: { width: 40, height: 40, borderRadius: 10, borderWidth: 2, borderColor: colors.line, borderStyle: 'dashed', backgroundColor: '#fff' },
  mechName: { fontWeight: '700', color: colors.ink },
  cancel: { textAlign: 'center', fontSize: 13, textDecorationLine: 'underline', color: colors.muted },
  rangeCard: { borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.panel, borderRadius: radii.lg, padding: 14, gap: 8 },
  rangeTitle: { fontWeight: '700', fontSize: 16, color: colors.ink },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center', paddingVertical: 6 },
});

import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, Card } from '../components/ui';
import { ChatBubble, Phone } from '../components/Icon';
import { DemoMap } from '../components/DemoMap';
import { Bump, Ripple, Rise } from '../components/Motion';
import { CancelSheet } from '../components/CancelSheet';
import { notify } from '../components/Toast';
import { colors } from '../theme';
import { driverCoord, Coord } from '../data/fixtures';
import { jobsRepository, JobStatus, getFollowUpJob, switchActiveJobTo } from '../data/jobsRepository';
import { haversineKm, estimateEtaMin } from '../lib/geo';
import { useI18n } from '../i18n';

type Props = NativeStackScreenProps<RootStackParamList, 'Tracking'>;
const POLL_MS = 2500;

// No mechanic-location tracking exists in the schema yet
// (docs/callusta-technical-blueprint.md §9/§20), so there's no real moving
// pin/ETA to animate — this now polls the real job status and advances
// the stepper off that, rather than a local countdown timer simulating it.
function stepIndexForStatus(status: JobStatus): number {
  switch (status) {
    case 'requested':
      return 0;
    case 'mechanic_en_route':
    case 'on_site_assessment':
    case 'quoted':
    case 'fleet_approval_pending':
      return 1;
    case 'accepted':
      return 2;
    case 'repairing':
      return 4;
    case 'completed':
      return 5;
    default:
      return 2;
  }
}

export default function TrackingScreen({ navigation }: Props) {
  const { t, tList, isRTL } = useI18n();
  const [stepIndex, setStepIndex] = useState(2);
  const [rawMechanicName, setMechanicFirstName] = useState('');
  const mechanicFirstName = rawMechanicName || t('tracking.yourMechanic');
  const [mechanicCoord, setMechanicCoord] = useState<Coord | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const notifiedRepairing = useRef(false);
  const navigatedRef = useRef(false);

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      // getMatchedProvider(), not getMatchedMechanic() — a tow-only job's
      // matched party is a towing company, which the mechanic-only lookup
      // never resolves (§7).
      const [job, mechanic] = await Promise.all([jobsRepository.getJob(), jobsRepository.getMatchedProvider()]);
      if (stopped || !job) return;
      // ADR-12/§7.4's no-shop handoff (Sep 8, second pass) — the on-site
      // mechanic released this job back to the sight-unseen pool
      // (release_to_shop_handoff, migration 0022): status regresses all
      // the way to 'requested' with a different mechanic still to be
      // matched. Nothing else on this screen expects status to ever go
      // backwards, so without this the driver would be stuck watching a
      // stepper reset to step 0 with a stale mechanic name/pin from
      // whoever just released it.
      if (job.status === 'requested' && !navigatedRef.current) {
        navigatedRef.current = true;
        notify(t('toast.jobReassigned'));
        navigation.replace('Matching');
        return;
      }
      setStepIndex(stepIndexForStatus(job.status));
      if (mechanic) {
        setMechanicFirstName(mechanic.name.split(' ')[0]);
        setMechanicCoord(mechanic.coord);
      }
      if (job.status === 'repairing' && !notifiedRepairing.current) {
        notifiedRepairing.current = true;
        notify(t('toast.mechanicArrived', { name: mechanic?.name.split(' ')[0] ?? mechanicFirstName }));
      }
      if (job.status === 'completed' && !navigatedRef.current) {
        // §7.3/§7.5 — a tow_and_repair job's "completed" here is only the
        // tow leg; the real repair is a separate, auto-created job. Wait
        // for it to actually land (createFollowUpRepairJobIfNeeded runs on
        // the provider's side, so there's a brief window right at
        // completion where it hasn't yet) rather than sending the driver
        // to Payment for a job that isn't really done.
        if (job.request_type === 'tow_and_repair') {
          const followUp = await getFollowUpJob(job.id);
          if (followUp) {
            navigatedRef.current = true;
            switchActiveJobTo(followUp.id);
            notify(t('toast.towCompletedRepairNext'));
            navigation.replace('Matching');
          }
          // else: keep polling, the follow-up job hasn't been created yet.
        } else {
          navigatedRef.current = true;
          navigation.replace('Payment');
        }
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

  const steps = tList('tracking.steps');
  const arrived = stepIndex >= 4;

  const confirmCancel = async (reason: string | null) => {
    setCancelOpen(false);
    await jobsRepository.cancelJob(reason);
    notify(t('toast.requestCancelled'));
    navigation.navigate('Home');
  };

  return (
    <Screen navigation={navigation}>
      <TopBar
        title={arrived ? t('tracking.arrived', { name: mechanicFirstName }) : t('tracking.onTheWay', { name: mechanicFirstName })}
        onBack={() => navigation.goBack()}
      />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Rise>
          <DemoMap
            height={160}
            pins={[
              { id: 'you', coord: driverCoord, label: t('common.you'), kind: 'you' },
              ...(mechanicCoord ? [{ id: 'mechanic', coord: mechanicCoord, label: mechanicFirstName, kind: 'mechanic' as const }] : []),
            ]}
          />
        </Rise>

        <Rise i={1}><Card style={[styles.etaCard, isRTL && styles.rowReverse]}>
          <View>
            <Text style={styles.etaValue}>{steps[stepIndex]}</Text>
            <Text style={styles.muted}>
              {mechanicCoord && stepIndex < 4
                ? t('tracking.minAway', { min: estimateEtaMin(haversineKm(driverCoord, mechanicCoord)) })
                : t('tracking.etaLabel')}
            </Text>
          </View>
          <View style={[styles.etaActions, isRTL && styles.rowReverse]}>
            <Pressable style={styles.iconBtn}>
              <Phone size={18} />
            </Pressable>
            <Pressable style={styles.iconBtn} onPress={() => navigation.navigate('Chat')}>
              <ChatBubble size={18} />
            </Pressable>
          </View>
        </Card></Rise>
        <Rise i={2}><Text style={styles.muted}>{t('tracking.privacyNote')}</Text></Rise>

        <View style={styles.stepper}>
          {steps.map((label, i) => {
            const done = i < stepIndex;
            const active = i === stepIndex;
            return (
              <Rise key={label} i={i} delay={300} style={styles.step}>
                <View style={styles.stepGutter}>
                  <Bump trigger={done || active}>
                    {active && <Ripple key={stepIndex} size={22} count={2} duration={1800} scaleTo={2} borderWidth={2} />}
                    <View style={[styles.stepDot, done && styles.stepDotDone, active && styles.stepDotActive]} />
                  </Bump>
                  {i < steps.length - 1 && <View style={[styles.stepLine, done && styles.stepLineDone]} />}
                </View>
                <Text style={[styles.stepText, !done && !active && styles.stepTextMuted]}>{label}</Text>
              </Rise>
            );
          })}
        </View>

        <Text style={styles.cancelJob} onPress={() => setCancelOpen(true)}>{t('tracking.cancelJob')}</Text>
      </ScrollView>
      <CancelSheet visible={cancelOpen} stage="enroute" mechanicName={mechanicFirstName} onConfirm={confirmCancel} onDismiss={() => setCancelOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  rowReverse: { flexDirection: 'row-reverse' },
  muted: { color: colors.muted, fontSize: 13 },
  etaCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  etaValue: { fontWeight: '700', fontSize: 18, color: colors.ink },
  etaActions: { flexDirection: 'row', gap: 8 },
  iconBtn: { width: 44, height: 44, borderRadius: 12, borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  stepper: { gap: 0 },
  step: { flexDirection: 'row', gap: 12 },
  stepGutter: { alignItems: 'center' },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2.5, borderColor: colors.line, backgroundColor: '#fff' },
  stepDotDone: { borderColor: colors.accentDark, backgroundColor: colors.accent },
  stepDotActive: { borderColor: colors.ink, backgroundColor: '#fff' },
  stepLine: { width: 2, flex: 1, minHeight: 20, backgroundColor: colors.panelLine },
  stepLineDone: { backgroundColor: colors.accent },
  stepText: { fontWeight: '700', fontSize: 14, color: colors.ink, paddingBottom: 20, paddingTop: 2 },
  stepTextMuted: { color: colors.muted, fontWeight: '400' },
  cancelJob: { textAlign: 'center', fontSize: 13, color: colors.muted, textDecorationLine: 'underline' },
});

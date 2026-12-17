import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, Card, PrimaryButton } from '../components/ui';
import { Check } from '../components/Icon';
import { JobFacts } from '../components/JobFacts';
import { colors } from '../theme';
import { mechanicRepository, JobRow } from '../data/jobsRepository';
import { describeIssue } from '../data/issues';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';
import { isAwaitingPriceDecision } from '../lib/jobFlow';
import { notify } from '../components/Toast';

type Props = NativeStackScreenProps<RootStackParamList, 'MechanicTracking'>;
const POLL_MS = 2500;

export default function MechanicTrackingScreen({ navigation }: Props) {
  const { t, tList, isRTL } = useI18n();
  const [job, setJob] = useState<JobRow | null>(null);
  const [total, setTotal] = useState<number | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [advancing, setAdvancing] = useState(false);
  const steps = tList('mechanicTracking.steps');
  const nextActionLabel = tList('mechanicTracking.nextActions');
  const done = stepIndex === steps.length - 1;

  // Polls so the screen notices the driver's (or fleet manager's) decision.
  // getJob() returns null once completeJob() clears the active job; the last
  // row stays cached for the completion summary.
  useEffect(() => {
    if (done) return;
    let stopped = false;
    const poll = async () => {
      const j = await mechanicRepository.getJob().catch(() => null);
      if (stopped || !j) return;
      setJob(j);
      if (j.status === 'cancelled') {
        stopped = true;
        clearInterval(id);
        Alert.alert(t('mechanicJob.declinedTitle'), j.fleet_decision_reason || (j.request_type === 'repair' ? undefined : t('mechanicJob.towPriceDeclined')));
        navigation.navigate('MechanicDashboard');
      } else if (j.status === 'repairing') {
        setStepIndex((s) => Math.max(s, 2)); // reopened mid-repair
      } else if (j.repair_location) {
        setStepIndex((s) => Math.max(s, 1)); // quoted on site: already arrived
      }
    };
    const id = setInterval(poll, POLL_MS);
    poll();
    mechanicRepository.getSubmittedQuoteTotal().then((v) => !stopped && setTotal(v));
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);

  const waiting = !!job && isAwaitingPriceDecision(job.status);

  const issue = job
    ? describeIssue(t, job.category, job.subcategory, job.description_tr || job.description || '')
    : { summary: t('issue.notSure'), note: '' };

  const advance = async () => {
    if (advancing) return;
    setAdvancing(true);
    try {
      const next = stepIndex + 1;
      // First two steps (On the way / Arrived) are mechanic-local UI only
      // — those transitions already happened on the job before this
      // screen (mechanic_en_route/on_site_assessment/quoted), so there's
      // nothing new to write to the DB for them. The two that matter are
      // real: entering "Repairing", and reaching "Completed".
      if (next === 2) {
        await mechanicRepository.advanceToRepairing();
      }
      if (next === steps.length - 1) {
        await mechanicRepository.completeJob();
      }
      setStepIndex(next);
    } catch {
      notify(t('auth.genericError'));
    } finally {
      setAdvancing(false);
    }
  };

  if (done) {
    return (
      <Screen navigation={navigation}>
        <ScrollView contentContainerStyle={styles.doneScroll}>
          <View style={styles.doneIcon}>
            <Check size={30} color="#fff" />
          </View>
          <Text style={styles.doneTitle}>{t('mechanicTracking.jobCompleted')}</Text>
          <Text style={styles.muted}>{t('mechanicTracking.invoiceSent', { amount: formatTRY(total ?? 0) })}</Text>
          <Card>
            <View style={[styles.line, isRTL && styles.rowReverse]}><Text style={styles.lineText}>{t('mechanicTracking.job')}</Text><Text style={styles.lineText}>{issue.summary}</Text></View>
            <View style={[styles.line, isRTL && styles.rowReverse]}><Text style={styles.lineText}>{t('mechanicTracking.earned')}</Text><Text style={styles.lineTextBold}>{formatTRY(total ?? 0)}</Text></View>
            <Text style={styles.muted}>{t(job?.fleet_id ? 'mechanicTracking.fleetNote' : 'mechanicTracking.cashNote')}</Text>
          </Card>
          <PrimaryButton label={t('mechanicTracking.backToDashboard')} onPress={() => navigation.replace('MechanicDashboard')} />
        </ScrollView>
      </Screen>
    );
  }

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('mechanicTracking.jobStatus', { status: steps[stepIndex] })} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Card>
          <Text style={styles.lineTextBold}>{issue.summary}</Text>
          <JobFacts job={job} claimed />
        </Card>

        {waiting && (
          <Card>
            <View style={[styles.line, isRTL && styles.rowReverse]}>
              <Text style={styles.lineTextBold}>{t('mechanicJob.towAwaitingTitle')}</Text>
              <ActivityIndicator color={colors.accentDark} />
            </View>
            {total != null && <Text style={styles.lineText}>{formatTRY(total)}</Text>}
          </Card>
        )}

        <View style={styles.stepper}>
          {steps.map((label, i) => (
            <View key={label} style={[styles.step, isRTL && styles.rowReverse]}>
              <View style={[styles.stepDot, i < stepIndex && styles.stepDotDone, i === stepIndex && styles.stepDotActive]} />
              <Text style={[styles.stepText, i > stepIndex && styles.stepTextMuted]}>{label}</Text>
            </View>
          ))}
        </View>

        <View style={{ flex: 1 }} />
        <PrimaryButton label={advancing ? '…' : nextActionLabel[stepIndex]} onPress={advance} disabled={advancing || !job || waiting} />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  rowReverse: { flexDirection: 'row-reverse' },
  doneScroll: { paddingHorizontal: 20, paddingTop: 60, paddingBottom: 40, gap: 16 },
  doneIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.accent, borderWidth: 3, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  doneTitle: { textAlign: 'center', fontWeight: '700', fontSize: 18, color: colors.ink },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  lineText: { fontSize: 14, color: colors.ink },
  lineTextBold: { fontSize: 15, fontWeight: '700', color: colors.ink },
  stepper: { gap: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepDot: { width: 18, height: 18, borderRadius: 9, borderWidth: 2.5, borderColor: colors.line, backgroundColor: '#fff' },
  stepDotDone: { borderColor: colors.accentDark, backgroundColor: colors.accent },
  stepDotActive: { borderColor: colors.ink, backgroundColor: '#fff' },
  stepText: { fontWeight: '700', fontSize: 14, color: colors.ink },
  stepTextMuted: { color: colors.muted, fontWeight: '400' },
});

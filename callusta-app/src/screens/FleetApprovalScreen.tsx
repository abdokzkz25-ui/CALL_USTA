import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, Card, PrimaryButton } from '../components/ui';
import { Check } from '../components/Icon';
import { PulseDot } from '../components/PulseDot';
import { PopIn, Rise } from '../components/Motion';
import { colors, radii } from '../theme';
import { jobsRepository, QuoteView, JobRow, isFleetPendingOverdue } from '../data/jobsRepository';
import { driverAccount, lineItemI18nKey } from '../data/fixtures';
import { notify } from '../components/Toast';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';

// docs/callusta-complete-job-workflow.md §9/§13 — a fleet-sponsored job's
// firm price now ALWAYS routes to a real fleet manager decision in
// callusta-backoffice (no `fleetApprovalThreshold` dollar cutoff anymore),
// and that decision is a real column on the job row
// (`jobs.status`/`fleet_decision_reason`), not a local timer stub. This
// screen just polls it — same pattern Matching already uses for the
// range gate — instead of calling a fake "approve after 1.6s" method.
// The decline outcome is EdgeFleetDeclined, reachable via the demo menu.
type Props = NativeStackScreenProps<RootStackParamList, 'FleetApproval'>;

const POLL_MS = 2500;

export default function FleetApprovalScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [approved, setApproved] = useState(false);
  const [declineReason, setDeclineReason] = useState<string | null>(null);
  const [quote, setQuote] = useState<QuoteView | null>(null);
  const [job, setJob] = useState<JobRow | null>(null);
  const [escalating, setEscalating] = useState(false);
  const [justEscalated, setJustEscalated] = useState(false);
  const fleetNameLabel = driverAccount.fleetName || t('common.yourFleetLower');
  const notifiedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    jobsRepository.getQuote().then((q) => !cancelled && setQuote(q));

    const poll = async () => {
      const j = await jobsRepository.getJob();
      if (cancelled || !j) return;
      setJob(j);
      if (j.status === 'accepted' && !notifiedRef.current) {
        notifiedRef.current = true;
        setApproved(true);
        notify(t('toast.fleetApproved', { fleet: fleetNameLabel }));
      } else if (j.status === 'cancelled' && j.cancelled_by === 'fleet_manager') {
        setDeclineReason(j.fleet_decision_reason || j.cancel_reason || t('fleetApproval.declinedGeneric'));
      }
    };

    poll();
    const interval = setInterval(poll, POLL_MS);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const overdue = !approved && !declineReason && isFleetPendingOverdue(job?.fleet_pending_since ?? null);

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('fleetApproval.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Rise><Card>
          <View style={[styles.row, isRTL && styles.rowReverse]}>
            <Text style={styles.lineBold}>{quote?.mechanicName ?? ''}</Text>
          </View>
          {(quote?.lineItems ?? []).map((li) => (
            <View key={li.key} style={styles.line}>
              <Text style={styles.lineText}>{t(lineItemI18nKey[li.key] ?? li.key)}</Text>
              <Text style={styles.lineText}>{formatTRY(li.amount)}</Text>
            </View>
          ))}
          <View style={styles.total}>
            <Text style={styles.totalText}>{t('payment.total')}</Text>
            <Text style={styles.totalText}>{formatTRY(quote?.total ?? 0)}</Text>
          </View>
        </Card></Rise>

        <Text style={styles.muted}>{t('fleetApproval.overLimitNote', { fleet: fleetNameLabel })}</Text>

        {declineReason ? (
          <View style={styles.declinedBox}>
            <Text style={styles.declinedText}>{declineReason}</Text>
          </View>
        ) : !approved && overdue ? (
          <View style={styles.declinedBox}>
            <Text style={styles.declinedText}>{t('matching.fleetOverdueNote')}</Text>
            <PrimaryButton
              label={justEscalated ? t('matching.fleetNotified') : escalating ? '…' : t('matching.notifyAgain')}
              onPress={escalate}
              disabled={escalating || justEscalated}
            />
          </View>
        ) : !approved ? (
          <View style={[styles.waitingRow, isRTL && styles.rowReverse]}>
            <PulseDot />
            <Text style={styles.muted}>{t('fleetApproval.routing', { fleet: fleetNameLabel })}</Text>
            <ActivityIndicator color={colors.accentDark} />
          </View>
        ) : (
          <View style={[styles.approvedRow, isRTL && styles.rowReverse]}>
            <PopIn style={styles.approvedIcon}>
              <Check size={18} color="#fff" strokeWidth={3} />
            </PopIn>
            <Text style={styles.approvedText}>{t('fleetApproval.approved', { fleet: fleetNameLabel })}</Text>
          </View>
        )}

        <View style={{ flex: 1 }} />
        {declineReason ? (
          <PrimaryButton label={t('fleetApproval.declinedDoneBtn')} onPress={() => navigation.popToTop()} />
        ) : (
          <PrimaryButton label={t('fleetApproval.continueBtn')} onPress={() => navigation.navigate('Tracking')} disabled={!approved} />
        )}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowReverse: { flexDirection: 'row-reverse' },
  lineBold: { fontWeight: '700', color: colors.ink },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: colors.panelLine },
  lineText: { fontSize: 14, color: colors.ink },
  total: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 8 },
  totalText: { fontSize: 18, fontWeight: '700', color: colors.ink },
  muted: { color: colors.muted, fontSize: 13 },
  waitingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center', paddingVertical: 10 },
  approvedRow: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'center', paddingVertical: 10 },
  approvedIcon: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  approvedText: { fontWeight: '700', color: colors.ink, fontSize: 14 },
  declinedBox: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.panelLine, borderRadius: radii.md, padding: 14, gap: 10 },
  declinedText: { color: colors.ink, fontSize: 14, textAlign: 'center', fontWeight: '600' },
});

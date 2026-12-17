import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, TopBar, Card, PrimaryButton, OutlineButton } from '../components/ui';
import { Bolt, Camera, ChatBubble } from '../components/Icon';
import { Rise, useCountUp } from '../components/Motion';
import { colors } from '../theme';
import { jobsRepository, QuoteView } from '../data/jobsRepository';
import { currentRequest, lineItemI18nKey } from '../data/fixtures';
import { describeIssue } from '../data/issues';
import { CancelSheet } from '../components/CancelSheet';
import { notify } from '../components/Toast';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';
import { isWorkStage } from '../lib/jobFlow';

type Props = NativeStackScreenProps<RootStackParamList, 'Quote'>;

// ADR-10 (docs/callusta-pricing-cancellation-dispute-policy.md §2): the
// on-site price is firm — accept or decline, no negotiate/counter-offer
// loop. This screen used to have a Negotiate path here; it's retired by
// policy, not just left unbuilt (the `quotes.status = 'negotiating'` /
// `counter_offer` column stay in the schema, just unused going forward).
const POLL_MS = 2500;

export default function QuoteScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [quote, setQuote] = useState<QuoteView | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [accepting, setAccepting] = useState(false);
  // ADR-12/§7.3 — before a quote exists, this screen just shows a generic
  // spinner for every intermediate status (mechanic_en_route, on_site_
  // assessment) except this one: the priority-2 fallback's driver never
  // sees a mechanic travel at all, so a bare "Quote…" spinner would read
  // as stuck rather than "your truck is on its way to a shop."
  const [dropoffAddress, setDropoffAddress] = useState<string | null>(null);
  const navigatedRef = useRef(false);
  const notifiedRef = useRef(false);

  useEffect(() => {
    let stopped = false;
    const poll = async () => {
      const q = await jobsRepository.getQuote();
      if (stopped || navigatedRef.current) return;
      if (!q) {
        const j = await jobsRepository.getJob();
        if (!stopped && j?.status === 'awaiting_tow_for_repair') setDropoffAddress(j.dropoff_address);
        return;
      }
      setQuote(q);
      if (!notifiedRef.current) {
        notifiedRef.current = true;
        notify(t('toast.quoteReady', { name: q.mechanicName }));
      }
      // §9/§13 — a fleet-sponsored job's firm price (repair OR tow) is
      // decided by the fleet manager, not the driver's own Accept button:
      // submitQuote()/claimAndQuoteTowJob() already routed the job
      // straight to `fleet_approval_pending`/`tow_pending_fleet_approval`
      // instead of `quoted`, so this screen never shows Accept/Decline for
      // it at all — it hands off to the real waiting-room UI
      // (FleetApprovalScreen) the moment it sees that status, same as
      // Matching does for the range gate.
      const job = await jobsRepository.getJob();
      if (!stopped && (job?.status === 'fleet_approval_pending' || job?.status === 'tow_pending_fleet_approval')) {
        navigatedRef.current = true;
        navigation.navigate('FleetApproval');
      } else if (!stopped && job && isWorkStage(job.status)) {
        // Already accepted (e.g. the fleet manager decided between two polls).
        navigatedRef.current = true;
        navigation.navigate('Tracking');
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

  const issue = quote ? describeIssue(t, quote.categoryId, quote.subissueId, quote.description) : null;
  // Counts up once the quote lands (whole lira while counting, exact at the end).
  const counted = useCountUp(quote?.total ?? 0, 1300, 700);
  const totalShown = quote && counted !== quote.total ? Math.round(counted) : quote?.total ?? 0;

  const acceptQuote = async () => {
    if (!quote || accepting) return;
    setAccepting(true);
    try {
      // Only meaningful for an independent driver's own quote — a fleet
      // job's status is already `fleet_approval_pending` (set by the
      // mechanic's submitQuote(), §13) by the time this screen has
      // anything to show, so the poll above redirects to FleetApproval
      // before a fleet driver would normally get a chance to tap this.
      await jobsRepository.acceptQuote();
      navigation.navigate('Tracking');
    } finally {
      setAccepting(false);
    }
  };

  const confirmCancel = async (reason: string | null) => {
    setCancelOpen(false);
    await jobsRepository.declineQuote(reason);
    notify(t('toast.requestCancelled'));
    navigation.navigate('Home');
  };

  if (!quote || !issue) {
    return (
      <Screen navigation={navigation}>
        <TopBar title={t('quote.waitingTitle')} onBack={() => navigation.goBack()} />
        <View style={styles.center}>
          <ActivityIndicator color={colors.accentDark} />
          <Text style={[styles.muted, { marginTop: 10 }]}>
            {dropoffAddress != null
              ? t('quote.beingTowed', { address: dropoffAddress ? ` (${dropoffAddress})` : '' })
              : t('quote.waitingBody')}
          </Text>
        </View>
      </Screen>
    );
  }

  return (
    <Screen navigation={navigation}>
      <TopBar title={t('quote.title')} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={styles.scroll}>
        <Rise style={[styles.row, isRTL && styles.rowReverse]}>
          <View style={styles.avatarLg} />
          <View>
            <Text style={styles.mechName}>{quote.mechanicName}</Text>
            <Text style={styles.muted}>
              {quote.mechanicRating != null ? `★ ${quote.mechanicRating} · ` : ''}
              {quote.mechanicSpecialty}
            </Text>
          </View>
        </Rise>

        <Rise i={1}><Card>
          <View style={[styles.row, isRTL && styles.rowReverse]}>
            <Bolt size={18} />
            <Text style={styles.issueTitle}>{issue.summary}</Text>
          </View>
          <View style={[styles.row, isRTL && styles.rowReverse, { marginTop: 10 }]}>
            {currentRequest.photoUri ? (
              <Image source={{ uri: currentRequest.photoUri }} style={styles.thumb} />
            ) : (
              <View style={styles.thumb}>
                <Camera size={20} />
              </View>
            )}
            <Text style={styles.muted}>{t('quote.fromRequest')}</Text>
          </View>
        </Card></Rise>

        <Rise i={2}><Card>
          {quote.lineItems.map((li, k) => (
            <Rise key={li.key} i={k} delay={350} y={8} style={styles.line}>
              <Text style={styles.lineText}>{t(lineItemI18nKey[li.key] ?? li.key)}</Text>
              <Text style={styles.lineText}>{formatTRY(li.amount)}</Text>
            </Rise>
          ))}
          <View style={styles.total}>
            <Text style={styles.totalText}>{t('quote.total')}</Text>
            <Text style={styles.totalText}>{formatTRY(totalShown)}</Text>
          </View>
          <Text style={[styles.muted, { marginTop: 6 }]}>{t('quote.priceNote')}</Text>
        </Card></Rise>

        <View style={{ flex: 1 }} />
        <Rise i={3}>
          <PrimaryButton
            label={accepting ? '…' : t('quote.acceptBtn', { amount: formatTRY(quote.total) })}
            onPress={acceptQuote}
            disabled={accepting}
          />
        </Rise>
        <Rise i={4}>
          <OutlineButton onPress={() => navigation.navigate('Chat')}>
            <ChatBubble size={16} />
            <Text style={styles.outlineText}>{t('quote.chatBtn')}</Text>
          </OutlineButton>
        </Rise>
        <Text style={styles.decline} onPress={() => setCancelOpen(true)}>{t('quote.declineLink')}</Text>
      </ScrollView>
      <CancelSheet visible={cancelOpen} stage="quoted" mechanicName={quote.mechanicName} onConfirm={confirmCancel} onDismiss={() => setCancelOpen(false)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowReverse: { flexDirection: 'row-reverse' },
  avatarLg: { width: 52, height: 52, borderRadius: 14, borderWidth: 2.5, borderColor: colors.line, borderStyle: 'dashed', backgroundColor: '#fff' },
  mechName: { fontWeight: '700', fontSize: 16, color: colors.ink },
  muted: { color: colors.muted, fontSize: 13 },
  issueTitle: { fontWeight: '700', color: colors.ink },
  thumb: { width: 64, height: 64, borderRadius: 10, borderWidth: 2, borderColor: colors.line, borderStyle: 'dashed', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 6, borderBottomWidth: 1, borderStyle: 'dashed', borderColor: colors.panelLine },
  lineText: { fontSize: 14, color: colors.ink },
  total: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: 10 },
  totalText: { fontSize: 20, fontWeight: '700', color: colors.ink },
  outlineText: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  decline: { textAlign: 'center', fontSize: 13, textDecorationLine: 'underline', color: colors.muted },
});

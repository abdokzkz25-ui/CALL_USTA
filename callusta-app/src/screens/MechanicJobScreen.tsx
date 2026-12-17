import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import { marketPrice } from '../lib/priceStats';
import { Alert, Image, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Screen, Card, PrimaryButton, OutlineButton } from '../components/ui';
import { Bolt, Pin, Check } from '../components/Icon';
import { JobFacts } from '../components/JobFacts';
import { Rise } from '../components/Motion';
import { colors, fonts, radii } from '../theme';
import { towPartner, towFeeDefault, LineItem } from '../data/fixtures';
import { describeIssue } from '../data/issues';
import { mechanicRepository, getPreviewJobId, getJobMediaUrls, JobRow } from '../data/jobsRepository';
import { haversineKm, estimateEtaMin } from '../lib/geo';
import { useI18n } from '../i18n';
import { formatTRY } from '../lib/money';
import { notify } from '../components/Toast';
import { isTruckAtShop } from '../lib/jobFlow';
import { isSupabaseConfigured } from '../lib/supabase';

type Props = NativeStackScreenProps<RootStackParamList, 'MechanicJob'>;

// ADR-10 (docs/callusta-pricing-cancellation-dispute-policy.md §2): claiming
// a job now requires disclosing a price range + reasoning in the same
// step — 'range_input' before the claim happens, 'awaiting_range' after,
// waiting on the driver's real accept/decline before assessment unlocks.
// §7.3 (docs/callusta-complete-job-workflow.md) — a towing-capable mechanic
// claiming a tow_and_repair job (priority-1, released_to_towing_companies
// still false) skips range/assessment entirely: claim + firm tow price in
// one step ('tow_quote_form'), then wait for approval exactly like the
// standalone TowingJobScreen does, since a tow price isn't diagnostic
// (§7.2's reasoning). The repair that follows is a real, separate,
// auto-created job (§7.5/migration 0016) — this screen doesn't continue
// into it directly; the mechanic sees it land as a fresh MechanicDashboard
// entry, already pre-assigned to them.
//
// ADR-12/§7.3's priority-2 fallback (migration 0020) — once priority-1 is
// exhausted, released_to_towing_companies flips to true and this SAME
// tow_and_repair job instead opens to a sight-unseen 'range_input' (this
// mechanic never travels — the truck does, once the range is accepted).
// isRemoteEstimate below tells the two tow_and_repair cases apart.
//
// ADR-12/§7.2's tow-only fallback — mirrors priority-1's tow_quote_form
// shape, just against a tow_only job whose towing-company pool gave up
// (released_to_towing_mechanics) instead of a tow_and_repair job.
type Stage =
  | 'loading'
  | 'request'
  | 'range_input'
  | 'awaiting_range'
  | 'awaiting_tow_delivery'
  | 'assessment'
  | 'tow'
  | 'quote'
  | 'tow_quote_form'
  | 'tow_awaiting_approval'
  // ADR-12/§7.4's no-shop handoff (Sep 8, second pass) — "needs shop" but
  // this mechanic has no shop_address of their own: instead of the
  // fixture tow flow above, they write up what they found and release
  // the job to the sight-unseen pool (§7.3's existing machinery).
  | 'handoff_notes'
  | 'handoff_sent';
type RepairLocationChoice = 'mobile' | 'shop';
const RANGE_POLL_MS = 2500;

export default function MechanicJobScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  const [job, setJob] = useState<JobRow | null>(null);
  const [stage, setStage] = useState<Stage>('loading');
  // No itemized parts/labor breakdown in this screen yet (ADR-10's fuller
  // itemization is a follow-up) — one lump price typed by the usta.
  const [price, setPrice] = useState('');
  const [repairLocation, setRepairLocation] = useState<RepairLocationChoice | null>(null);
  const [towConfirmed, setTowConfirmed] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [sending, setSending] = useState(false);
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [hasVideo, setHasVideo] = useState(false);
  const [rangeMin, setRangeMin] = useState('');
  const [rangeMax, setRangeMax] = useState('');
  const [rangeComment, setRangeComment] = useState('');
  const [towPrice, setTowPrice] = useState('3500');
  // ADR-12/§7.3/§7.6 — priority-1's drop-off is THIS mechanic's own shop,
  // known before the job row itself is updated with it (claimAndQuoteTowJob
  // only writes dropoff_* once the claim actually lands) — fetched once so
  // the route/distance can be shown before pricing, same as §7.6 requires.
  const [ownShop, setOwnShop] = useState<{ address: string | null; lat: number | null; lng: number | null } | null>(null);
  const [handoffNotes, setHandoffNotes] = useState('');
  const [sendingHandoff, setSendingHandoff] = useState(false);
  const stageRef = useRef<Stage>('loading');
  stageRef.current = stage;

  useEffect(() => {
    const previewId = getPreviewJobId();
    if (!previewId) {
      setStage('request');
      return;
    }
    mechanicRepository.getPreviewJob(previewId).then(async (j) => {
      setJob(j);
      if (j?.price_range_min != null) setRangeMin(String(j.price_range_min));
      if (j?.price_range_max != null) setRangeMax(String(j.price_range_max));
      if (j && isTruckAtShop(j)) {
        setRepairLocation('shop');
        setStage('quote');
        return;
      }
      setStage(
        j?.status === 'range_proposed' || j?.status === 'range_pending_fleet_approval'
          ? 'awaiting_range'
          : j?.status === 'range_accepted'
            ? 'awaiting_range'
            : j?.status === 'awaiting_tow_for_repair'
              ? 'awaiting_tow_delivery'
              : j?.status === 'mechanic_en_route' || j?.status === 'on_site_assessment'
                ? 'assessment'
                : j?.status === 'quoted' || j?.status === 'fleet_approval_pending' || j?.status === 'tow_pending_fleet_approval'
                  ? 'tow_awaiting_approval'
                  : 'request'
      );
    });
    mechanicRepository.getOwnShop().then((shop) => shop && setOwnShop(shop));
  }, []);

  // Read again once the job is taken: the photo may still have been uploading.
  const claimed = !['loading', 'request', 'range_input', 'tow_quote_form', 'handoff_sent'].includes(stage);
  const jobId = job?.id;
  useEffect(() => {
    if (!jobId) return;
    let stopped = false;
    (async () => {
      const j = await mechanicRepository.getPreviewJob(jobId);
      const media = j && (await getJobMediaUrls(j));
      if (stopped || !media) return;
      setPhotoUrl(media.photoUrl);
      setHasVideo(!!media.videoUrl);
    })().catch(() => undefined);
    return () => { stopped = true; };
  }, [jobId, claimed]);

  const issue = job
    ? describeIssue(t, job.category, job.subcategory, job.description_tr || job.description || '')
    : { summary: t('issue.notSure'), note: '' };

  // ADR-12/§7.3 — this tow_and_repair job already exhausted priority-1
  // (the towing-capable-mechanic pool) and is open to a sight-unseen
  // range instead. Computed from the job as claimed/previewed, not
  // re-derived per render, since it shouldn't change mid-flow.
  const isRemoteEstimate = job?.request_type === 'tow_and_repair' && job?.released_to_towing_companies === true;
  // Computed from demo jobs, so never shown to a real usta as market data.
  const market = isSupabaseConfigured ? null : marketPrice(job?.category ?? null, job?.subcategory);
  const isFallbackTow = job?.request_type === 'tow_only' && job?.released_to_towing_mechanics === true;

  // Claiming is binding for the driver — ask once before it lands.
  const confirmClaim = (go: () => void) =>
    Alert.alert(t('mechanicJob.confirmClaimTitle'), t('mechanicJob.confirmClaimBody'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('mechanicJob.confirmClaimYes'), onPress: go },
    ]);

  const sendRange = async () => {
    const previewId = getPreviewJobId();
    const min = Number(rangeMin);
    const max = Number(rangeMax);
    if (!previewId || claiming || !min || !max || max < min || !rangeComment.trim()) return;
    setClaiming(true);
    const claimed = isRemoteEstimate
      ? await mechanicRepository.claimRemoteEstimate(previewId, { min, max, comment: rangeComment.trim() })
      : await mechanicRepository.claimJob(previewId, { min, max, comment: rangeComment.trim() });
    setClaiming(false);
    if (!claimed) {
      Alert.alert(t('mechanicJob.alreadyTakenTitle'), t('mechanicJob.alreadyTakenBody'));
      navigation.navigate('MechanicDashboard');
      return;
    }
    setStage('awaiting_range');
  };

  // Polls until the driver accepts/declines the disclosed range — no
  // Realtime subscription (same reasoning as the driver-side screens:
  // no confirmed `supabase_realtime` publication, polling needs no new infra).
  // ADR-12 — a remote-estimate range doesn't lead to this mechanic
  // traveling: once accepted, the driver's own acceptRange() auto-dispatches
  // a tow to bring the truck here instead (migration 0020), so this screen
  // waits out that delivery ('awaiting_tow_delivery') rather than calling
  // advanceToEnRoute() and jumping straight to on-site assessment.
  useEffect(() => {
    if (stage !== 'awaiting_range' && stage !== 'awaiting_tow_delivery') return;
    let stopped = false;
    const poll = async () => {
      const j = await mechanicRepository.getJob();
      if (stopped) return;
      if (stageRef.current === 'awaiting_range' && j?.status === 'range_accepted') {
        if (isRemoteEstimate) {
          setStage('awaiting_tow_delivery');
          return;
        }
        await mechanicRepository.advanceToEnRoute();
        if (!stopped) setStage('assessment');
      } else if (stageRef.current === 'awaiting_range' && j?.status === 'awaiting_tow_for_repair') {
        // Rare race: the driver's acceptRange() already dispatched the tow
        // between this poll tick and the last one.
        setStage('awaiting_tow_delivery');
      } else if (stageRef.current === 'awaiting_tow_delivery' && j?.status === 'on_site_assessment') {
        setRepairLocation('shop');
        setStage('quote');
      } else if (j?.status === 'cancelled') {
        Alert.alert(t('mechanicJob.rangeDeclinedTitle'), t('mechanicJob.rangeDeclinedBody'));
        navigation.navigate('MechanicDashboard');
      }
    };
    poll();
    const id = setInterval(poll, RANGE_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const sendTowQuote = async () => {
    const previewId = getPreviewJobId();
    const amount = Number(towPrice);
    if (!previewId || claiming || !amount) return;
    setClaiming(true);
    const claimed = isFallbackTow
      ? await mechanicRepository.claimAndQuoteFallbackTow(previewId, [{ key: 'tow', amount }], amount)
      : await mechanicRepository.claimAndQuoteTowJob(previewId, [{ key: 'tow', amount }], amount);
    setClaiming(false);
    if (!claimed) {
      Alert.alert(t('mechanicJob.alreadyTakenTitle'), t('mechanicJob.alreadyTakenBody'));
      navigation.navigate('MechanicDashboard');
      return;
    }
    setStage('tow_awaiting_approval');
  };

  // Same polling pattern as 'awaiting_range' above — waits for either the
  // independent driver's own accept (job.status -> 'accepted') or a fleet
  // manager's decision, whichever gate applies (§13).
  useEffect(() => {
    if (stage !== 'tow_awaiting_approval') return;
    let stopped = false;
    const poll = async () => {
      const j = await mechanicRepository.getJob();
      if (stopped || stageRef.current !== 'tow_awaiting_approval') return;
      if (j?.status === 'accepted') {
        navigation.navigate('MechanicTracking');
      } else if (j?.status === 'cancelled') {
        Alert.alert(t('mechanicJob.declinedTitle'), j.fleet_decision_reason || j.cancel_reason || t('mechanicJob.towPriceDeclined'));
        navigation.navigate('MechanicDashboard');
      }
    };
    poll();
    const id = setInterval(poll, RANGE_POLL_MS);
    return () => {
      stopped = true;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage]);

  const chooseLocation = async (loc: RepairLocationChoice) => {
    setRepairLocation(loc);
    if (loc === 'shop') {
      // ADR-12/§7.4 — a mechanic with their own shop still goes through
      // the old fixture flow below (§7.4's own flagged, separate open
      // item); one with no shop of their own releases to the network
      // instead, carrying their real findings forward.
      if (ownShop?.address) {
        await mechanicRepository.setRepairLocation('shop');
        setStage('tow');
      } else {
        // release_to_shop_handoff (migration 0022) requires status =
        // 'on_site_assessment' — normally a side effect of
        // setRepairLocation(), which this branch deliberately skips.
        await mechanicRepository.beginOnSiteAssessment();
        setStage('handoff_notes');
      }
    } else {
      await mechanicRepository.setRepairLocation('mobile');
      setStage('quote');
    }
  };

  const sendHandoff = async () => {
    if (sendingHandoff || !handoffNotes.trim()) return;
    setSendingHandoff(true);
    try {
      await mechanicRepository.releaseToShopHandoff(handoffNotes.trim());
      setStage('handoff_sent');
    } finally {
      setSendingHandoff(false);
    }
  };

  const confirmTow = async () => {
    setTowConfirmed(true);
    await mechanicRepository.setRepairLocation('shop', { partner: towPartner, fee: towFeeDefault });
    setStage('quote');
  };

  // The firm price: what the usta types, plus the tow fee as its own line.
  const repairPrice = Number(price) || 0;
  const towFee = repairLocation === 'shop' && towConfirmed ? towFeeDefault : 0;
  const sendQuote = async () => {
    if (!repairPrice || sending) return;
    setSending(true);
    try {
      const items: LineItem[] = [{ key: 'labor', amount: repairPrice }];
      if (towFee) items.push({ key: 'tow', amount: towFee });
      await mechanicRepository.submitQuote(items, repairPrice + towFee);
      navigation.navigate('MechanicTracking');
    } catch {
      notify(t('auth.genericError'));
    } finally {
      setSending(false);
    }
  };

  if (stage === 'loading') {
    return (
      <Screen navigation={navigation}>
        <View style={styles.center} />
      </Screen>
    );
  }

  return (
    <Screen navigation={navigation}>
      <View style={[styles.topbar, isRTL && styles.rowReverse]}>
        <Text style={styles.title}>{t('mechanicJob.newRequest')}</Text>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        {/* New job "drops in" from above, like an incoming request card. */}
        <Rise y={-40}><Card>
          <View style={[styles.row, isRTL && styles.rowReverse]}>
            <Bolt size={20} />
            <Text style={styles.issueTitle}>{issue.summary}</Text>
          </View>
          {job?.blocking_traffic && (
            <View style={[styles.row, isRTL && styles.rowReverse, { marginTop: 10 }]}>
              <Pin size={18} />
              <Text style={styles.muted}>⚠ {t('towingJob.blockingTraffic')}</Text>
            </View>
          )}
          <JobFacts job={job} claimed={claimed} />
          {(photoUrl || hasVideo) && (
            <View style={[styles.row, isRTL && styles.rowReverse, { marginTop: 10 }]}>
              {photoUrl && (
                <Pressable accessibilityRole="imagebutton" accessibilityLabel={t('home.photoAttached')} onPress={() => setPhotoOpen(true)}>
                  <Image source={{ uri: photoUrl }} style={styles.photo} />
                </Pressable>
              )}
              {hasVideo && (
                <View style={[styles.thumb, styles.thumbPlaceholder]}>
                  <Check size={20} color={colors.accentDark} strokeWidth={3} />
                  <Text style={styles.mutedTiny}>{t('home.videoAttached')}</Text>
                </View>
              )}
            </View>
          )}
          {issue.note && <Text style={styles.quoteNote}>&ldquo;{issue.note}&rdquo;</Text>}
        </Card></Rise>

        {stage === 'request' && (
          <Rise i={3} style={[styles.actionsRow, isRTL && styles.rowReverse]}>
            <View style={{ flex: 1 }}>
              <OutlineButton label={t('mechanicJob.decline')} onPress={() => navigation.navigate('MechanicDashboard')} />
            </View>
            <View style={{ flex: 1 }}>
              <PrimaryButton
                label={t('mechanicJob.accept')}
                onPress={() =>
                  setStage(
                    (job?.request_type === 'tow_and_repair' && !isRemoteEstimate) || isFallbackTow
                      ? 'tow_quote_form'
                      : 'range_input'
                  )
                }
              />
            </View>
          </Rise>
        )}

        {stage === 'tow_quote_form' && (
          <View style={styles.stageCard}>
            {(() => {
              // ADR-12/§7.6 — priority-1's drop-off is this mechanic's own
              // shop (ownShop, fetched on mount); the tow-only fallback's
              // is already on the job row (set at creation or by
              // create_tow_for_remote_estimate).
              const dropoffAddr = isFallbackTow ? job?.dropoff_address : ownShop?.address;
              const dropoffLat = isFallbackTow ? job?.dropoff_lat : ownShop?.lat;
              const dropoffLng = isFallbackTow ? job?.dropoff_lng : ownShop?.lng;
              const canEstimate = job?.lat != null && job?.lng != null && dropoffLat != null && dropoffLng != null;
              const km = canEstimate ? haversineKm({ latitude: job!.lat!, longitude: job!.lng! }, { latitude: dropoffLat!, longitude: dropoffLng! }) : null;
              return (
                <View style={{ gap: 2, marginBottom: 4 }}>
                  <Text style={styles.formTitle}>{t('common.route')}</Text>
                  <Text style={styles.muted}>{t('common.dropoff', { address: dropoffAddr || t('common.notOnFile') })}</Text>
                  <Text style={styles.mutedSmallBold}>
                    {km != null ? t('common.routeEstimate', { km: Math.round(km), min: estimateEtaMin(km) }) : t('common.noDistance')}
                  </Text>
                </View>
              );
            })()}
            <Text style={styles.formTitle}>{t('mechanicJob.towPriceFormTitle')}</Text>
            <Text style={styles.muted}>{t('mechanicJob.towPriceFormNote')}</Text>
            <View style={styles.field}>
              <Text style={styles.fieldPrefix}>₺</Text>
              <TextInput
                style={styles.fieldInput}
                value={towPrice}
                onChangeText={setTowPrice}
                keyboardType="number-pad"
                placeholder="3500"
                placeholderTextColor={colors.line}
              />
            </View>
            <PrimaryButton
              label={claiming ? '…' : t('mechanicJob.sendTowPrice')}
              onPress={() => confirmClaim(sendTowQuote)}
              disabled={claiming || !towPrice}
            />
          </View>
        )}

        {stage === 'tow_awaiting_approval' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('mechanicJob.towAwaitingTitle')}</Text>
            <Text style={styles.muted}>{t('mechanicJob.towAwaitingNote', { amount: formatTRY(Number(towPrice)) })}</Text>
          </View>
        )}

        {stage === 'range_input' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{isRemoteEstimate ? t('mechanicJob.rangeTitleRemote') : t('mechanicJob.rangeTitle')}</Text>
            <Text style={styles.muted}>
              {isRemoteEstimate
                ? job?.handoff_notes
                  ? t('mechanicJob.rangeNoteHandoff')
                  : t('mechanicJob.rangeNoteRemote')
                : t('mechanicJob.rangeNote')}
            </Text>
            {isRemoteEstimate && job?.handoff_notes && (
              <View style={styles.handoffNotesBox}>
                <Text style={styles.handoffNotesLabel}>{t('mechanicJob.handoffFindings')}</Text>
                <Text style={styles.muted}>{job.handoff_notes}</Text>
              </View>
            )}
            {market && (
              <View style={styles.marketBox}>
                <Text style={styles.handoffNotesLabel}>{t('mechanicJob.marketTitle')}</Text>
                <Text style={styles.marketLine}>{t('mechanicJob.marketLine', { n: market.n, low: formatTRY(market.low), high: formatTRY(market.high), median: formatTRY(market.median) })}</Text>
                <Text style={styles.muted}>{t('mechanicJob.marketNote')}</Text>
                <OutlineButton label={t('mechanicJob.marketUse')} onPress={() => { setRangeMin(String(market.low)); setRangeMax(String(market.high)); }} />
              </View>
            )}
            <View style={[styles.fieldsRow, isRTL && styles.rowReverse]}>
              <View style={styles.field}>
                <Text style={styles.fieldPrefix}>₺</Text>
                <TextInput style={styles.fieldInput} value={rangeMin} onChangeText={setRangeMin} keyboardType="number-pad" placeholder="5000" placeholderTextColor={colors.line} />
              </View>
              <View style={styles.field}>
                <Text style={styles.fieldPrefix}>₺</Text>
                <TextInput style={styles.fieldInput} value={rangeMax} onChangeText={setRangeMax} keyboardType="number-pad" placeholder="9000" placeholderTextColor={colors.line} />
              </View>
            </View>
            <TextInput
              style={styles.commentInput}
              value={rangeComment}
              onChangeText={setRangeComment}
              placeholder={t('mechanicJob.rangeCommentPlaceholder')}
              placeholderTextColor={colors.line}
              multiline
              numberOfLines={3}
            />
            <PrimaryButton
              label={claiming ? '…' : t('mechanicJob.sendRange')}
              onPress={() => confirmClaim(sendRange)}
              disabled={claiming || !rangeMin || !rangeMax || !rangeComment.trim()}
            />
          </View>
        )}

        {stage === 'awaiting_range' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('mechanicJob.awaitingRangeTitle')}</Text>
            <Text style={styles.muted}>
              {isRemoteEstimate
                ? t('mechanicJob.awaitingRangeRemote', { min: formatTRY(Number(rangeMin)), max: formatTRY(Number(rangeMax)) })
                : t('mechanicJob.awaitingRange', { min: formatTRY(Number(rangeMin)), max: formatTRY(Number(rangeMax)) })}
            </Text>
          </View>
        )}

        {stage === 'awaiting_tow_delivery' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('mechanicJob.towDeliveryTitle')}</Text>
            <Text style={styles.muted}>
              {t('mechanicJob.towDeliveryNote', { address: job?.dropoff_address ? ` (${job.dropoff_address})` : '' })}
            </Text>
          </View>
        )}

        {stage === 'assessment' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('mechanicJob.assessmentTitle')}</Text>
            <View style={[styles.row, isRTL && styles.rowReverse]}>
              <Check size={16} color={colors.accentDark} strokeWidth={3} />
              <Text style={styles.muted}>{t('mechanicJob.visualDone')}</Text>
            </View>
            <View style={[styles.row, isRTL && styles.rowReverse]}>
              <Check size={16} color={colors.accentDark} strokeWidth={3} />
              <Text style={styles.muted}>{t('mechanicJob.diagnosticDone')}</Text>
            </View>
            <Text style={[styles.muted, { marginTop: 4 }]}>{t('mechanicJob.canFixHere')}</Text>
            <View style={[styles.actionsRow, isRTL && styles.rowReverse]}>
              <View style={{ flex: 1 }}>
                <OutlineButton label={t('mechanicJob.needsShop')} onPress={() => chooseLocation('shop')} />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton label={t('mechanicJob.fixHere')} onPress={() => chooseLocation('mobile')} />
              </View>
            </View>
          </View>
        )}

        {stage === 'tow' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('mechanicJob.arrangeTow')}</Text>
            <View style={[styles.fieldsRow, isRTL && styles.rowReverse]}>
              <View style={[styles.field, { flex: 2 }]}>
                <Text style={styles.fieldValue}>{towPartner}</Text>
              </View>
              <View style={styles.field}>
                <Text style={styles.fieldValue}>{formatTRY(towFeeDefault)}</Text>
              </View>
            </View>
            <Text style={styles.muted}>{t('mechanicJob.towFeeNote')}</Text>
            <PrimaryButton label={t('mechanicJob.confirmTow')} onPress={confirmTow} />
          </View>
        )}

        {stage === 'handoff_notes' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('mechanicJob.handoffTitle')}</Text>
            <Text style={styles.muted}>
              {t('mechanicJob.handoffNote')}
            </Text>
            <TextInput
              style={styles.commentInput}
              value={handoffNotes}
              onChangeText={setHandoffNotes}
              placeholder={t('mechanicJob.handoffPlaceholder')}
              placeholderTextColor={colors.line}
              multiline
              numberOfLines={4}
            />
            <PrimaryButton
              label={sendingHandoff ? '…' : t('mechanicJob.handoffBtn')}
              onPress={sendHandoff}
              disabled={sendingHandoff || !handoffNotes.trim()}
            />
          </View>
        )}

        {stage === 'handoff_sent' && (
          <View style={styles.stageCard}>
            <Text style={styles.formTitle}>{t('mechanicJob.handoffSentTitle')}</Text>
            <Text style={styles.muted}>
              {t('mechanicJob.handoffSentNote')}
            </Text>
            <PrimaryButton label={t('mechanicTracking.backToDashboard')} onPress={() => navigation.replace('MechanicDashboard')} />
          </View>
        )}

        {stage === 'quote' && (
          <View style={styles.quoteForm}>
            <Text style={styles.formTitle}>
              {repairLocation === 'shop' ? t('mechanicJob.shopQuoteTitle') : t('mechanicJob.mobileQuoteTitle')}
            </Text>
            {repairLocation === 'shop' && towConfirmed && (
              <Text style={styles.muted}>{t('mechanicJob.towIncludedNote', { fee: formatTRY(towFeeDefault), partner: towPartner })}</Text>
            )}
            <View style={[styles.fieldsRow, isRTL && styles.rowReverse]}>
              <View style={styles.field}>
                <Text style={styles.fieldPrefix}>₺</Text>
                <TextInput
                  style={styles.fieldInput}
                  value={price}
                  onChangeText={(v) => setPrice(v.replace(/[^0-9]/g, ''))}
                  keyboardType="number-pad"
                  placeholder="6750"
                  placeholderTextColor={colors.line}
                />
              </View>
            </View>
            {job?.price_range_min != null && job.price_range_max != null && (
              <Text style={styles.muted}>{t('matching.estimatedRange', { min: formatTRY(job.price_range_min), max: formatTRY(job.price_range_max) })}</Text>
            )}
            {towFee > 0 && repairPrice > 0 && <Text style={styles.mutedSmallBold}>{t('payment.total')}: {formatTRY(repairPrice + towFee)}</Text>}
            <PrimaryButton label={sending ? '…' : t('mechanicJob.sendQuote')} onPress={sendQuote} disabled={sending || !repairPrice} />
          </View>
        )}
      </ScrollView>
      <Modal visible={photoOpen} transparent animationType="fade" onRequestClose={() => setPhotoOpen(false)}>
        <Pressable style={styles.photoFull} accessibilityLabel={t('common.cancel')} onPress={() => setPhotoOpen(false)}>
          {photoUrl && <Image source={{ uri: photoUrl }} style={{ width: '100%', height: '80%' }} resizeMode="contain" />}
        </Pressable>
      </Modal>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1 },
  topbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  rowReverse: { flexDirection: 'row-reverse' },
  title: { fontSize: 17, fontWeight: '700', color: colors.ink },
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  issueTitle: { fontWeight: '700', color: colors.ink },
  muted: { color: colors.muted, fontSize: 13 },
  mutedSmallBold: { color: colors.ink, fontSize: 12, fontWeight: '700' },
  handoffNotesBox: { gap: 4, padding: 10, borderRadius: radii.md, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.panelLine },
  handoffNotesLabel: { fontSize: 11, fontWeight: '700', color: colors.ink },
  quoteNote: { fontStyle: 'italic', color: colors.muted, marginTop: 10 },
  thumb: { width: 60, height: 60, borderRadius: 10, borderWidth: 2, borderColor: colors.line, borderStyle: 'dashed', backgroundColor: '#fff' },
  photo: { width: 120, height: 90, borderRadius: 10, backgroundColor: colors.panel },
  photoFull: { flex: 1, backgroundColor: 'rgba(0,0,0,0.92)', justifyContent: 'center' },
  thumbPlaceholder: { alignItems: 'center', justifyContent: 'center', gap: 2 },
  mutedTiny: { color: colors.muted, fontSize: 9, textAlign: 'center' },
  actionsRow: { flexDirection: 'row', gap: 10 },
  stageCard: { borderTopWidth: 2, borderColor: colors.panelLine, paddingTop: 16, gap: 10 },
  quoteForm: { borderTopWidth: 2, borderColor: colors.panelLine, paddingTop: 16, gap: 12 },
  formTitle: { fontWeight: '700', color: colors.ink },
  fieldsRow: { flexDirection: 'row', gap: 10 },
  field: { flex: 1, height: 52, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 4 },
  fieldPrefix: { color: colors.muted },
  fieldValue: { color: colors.ink, fontWeight: '600' },
  fieldInput: { flex: 1, color: colors.ink, fontWeight: '600', fontSize: 15 },
  commentInput: { minHeight: 60, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', padding: 12, color: colors.ink, fontSize: 13, textAlignVertical: 'top' },
  marketBox: { gap: 6, padding: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.panelLine, backgroundColor: colors.panel },
  marketLine: { fontWeight: '700', fontSize: 15, color: colors.ink },
});

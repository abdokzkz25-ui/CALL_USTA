import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useReducer, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, useWindowDimensions, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import Svg, { Path } from 'react-native-svg';
import { Camera as MapCamera, CameraRef, Map, ViewAnnotation } from '@maplibre/maplibre-react-native';
import { MAP_STYLE } from '../components/mapStyle';
import { RootStackParamList } from '../navigation/types';
import { Button, Screen, LangButton, Segmented } from '../components/ui';
import { Rise } from '../components/Motion';
import { Pin, Siren, Camera, Check, Gear, Clock } from '../components/Icon';
import { colors, fonts, radii, shadow } from '../theme';
import { currentRequest, RequestMobility, RequestType, Coord, driverCoord, driverPin, driverPinLabel, setDriverPin } from '../data/fixtures';
import { getFix, reverseGeocodeLabel } from '../lib/location';
import { issueCategoryIds, subissueIdsByCategory, IssueCategoryId } from '../data/issues';
import { jobsRepository } from '../data/jobsRepository';
import { notify } from '../components/Toast';
import { useI18n } from '../i18n';
import { promptOpenSettings } from '../lib/permissions';
import { IntakeAssistant } from '../components/IntakeAssistant';
import { AssistantFab } from '../components/AssistantFab';
import { agentsEnabled, mergeDraft, type IntakeDraft } from '../lib/agentsClient';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

// Above this the fix could be on the wrong carriageway or the service road.
const LOW_ACCURACY_M = 100;
const STALE_MS = 5 * 60 * 1000;
const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// A distinct outline for each diagnosis tile, in the Sol 24px icon grid.
const categoryPaths: Record<IssueCategoryId, string> = {
  electrical: 'M13 2 4 14h7l-1 8 10-13h-7l1-7Z',
  engine: 'M3 9h3l3-3h7v3h3l2 3v6H6l-3-3V9Zm7-6h5M12 3v3M1 11v5M7 18v3m10-3v3',
  brakes: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16Zm0 5a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM3 4 1 8m20-4 2 4',
  tire: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm0 5a5 5 0 1 0 0 10 5 5 0 0 0 0-10ZM12 2v5m0 10v5M2 12h5m10 0h5',
  diesel: 'M4 21V4h10v17M4 9h10M2 21h14m-2-10h3v6a2 2 0 0 0 4 0V8l-3-3m1 3h2',
  transmission: 'M6 3v18M18 3v9H6m6 0v9M4 3h4m2 18h4m2-18h4M4 21h4',
  trailer: 'M2 5h17v12H2V5Zm1 12v2m16-10h3v10h-3M5 17a2 2 0 1 0 0 4 2 2 0 0 0 0-4Zm11 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z',
  reefer: 'M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4m12 14-1-4 4-1M6 19l1-4-4-1m18-4-4-1 1-4',
};
function CategoryIcon({ category, selected }: { category: IssueCategoryId; selected: boolean }) {
  return <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={selected ? colors.accent : colors.ink} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round"><Path d={categoryPaths[category]} /></Svg>;
}

function AttachButton({
  label, uri, isVideo, onPick,
}: { label: string; uri: string | null; isVideo?: boolean; onPick: () => void }) {
  return (
    <Pressable style={styles.attachBox} onPress={onPick}>
      {uri ? (
        <>
          {isVideo ? (
            <View style={styles.attachThumb}>
              <Check size={16} color={colors.accentDark} strokeWidth={3} />
            </View>
          ) : (
            <Image source={{ uri }} style={styles.attachThumb} />
          )}
          <Text style={styles.attachLabel}>{label}</Text>
        </>
      ) : (
        <>
          <View style={styles.attachThumb}>
            <Camera size={18} />
          </View>
          <Text style={styles.attachLabel}>{label}</Text>
        </>
      )}
    </Pressable>
  );
}

export default function HomeScreen({ navigation }: Props) {
  const { t, isRTL } = useI18n();
  // docs/callusta-complete-job-workflow.md §2 — asked before category, since
  // an immobile truck skips diagnosis entirely and goes straight to §7's
  // towing paths. 'moves' is the default so the original one-tap flow is
  // unchanged for the common case.
  const [mobility, setMobility] = useState<RequestMobility>('moves');
  const [requestType, setRequestType] = useState<RequestType>('repair');
  // ADR-12/§2/§7.2 — tow-only asks for this directly; nobody else in the
  // system could know where an undiagnosed, immobile truck should go.
  const [dropoffAddress, setDropoffAddress] = useState('');
  const [selected, setSelected] = useState<IssueCategoryId | null>(null);
  const [subissue, setSubissue] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [photoUri, setPhotoUri] = useState<string | null>(null);
  const [photoMimeType, setPhotoMimeType] = useState<string | undefined>(undefined);
  const [videoUri, setVideoUri] = useState<string | null>(null);
  const [videoMimeType, setVideoMimeType] = useState<string | undefined>(undefined);
  const [blockingTraffic, setBlockingTraffic] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  // Last applied Yol Asistanı draft — its Turkish summary + flags go to the usta.
  const [agentDraft, setAgentDraft] = useState<IntakeDraft | null>(null);
  const [botOpen, setBotOpen] = useState(false);
  const applyDraft = (d: IntakeDraft) => {
    const m = mergeDraft({ description, selected, subissue, blockingTraffic, mobility, requestType }, d);
    setDescription(m.description);
    setSelected(m.selected);
    setSubissue(m.subissue);
    setBlockingTraffic(m.blockingTraffic);
    setMobility(m.mobility);
    setRequestType(m.requestType);
    setDetailsOpen(true);
    setAgentDraft(d);
    setBotOpen(false);
  };
  const { height } = useWindowDimensions();
  const [stageHeight, setStageHeight] = useState(height);
  const sheetTop = Math.min(260, stageHeight * 0.30);
  // driverPin lives in fixtures (read by Matching/Tracking/requestHelp);
  // this just re-renders when it changes, and every 30 s for staleness.
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const [locating, setLocating] = useState(false);
  const [gpsDenied, setGpsDenied] = useState(false);
  const mapRef = useRef<CameraRef>(null);
  // Bumped on every manual pin move and on unmount, so a GPS fix that
  // lands late never overwrites the pin the driver just placed.
  const gpsOp = useRef(0);

  const placePin = async (coord: Coord, source: 'gps' | 'manual', accuracyM: number | null = null, fixedAt?: number) => {
    setDriverPin(coord, source, accuracyM, fixedAt);
    rerender();
    const label = await reverseGeocodeLabel(coord);
    // Only keep the label if the pin hasn't moved again while geocoding.
    if (label && driverCoord.latitude === coord.latitude && driverCoord.longitude === coord.longitude) {
      driverPin.label = label;
      rerender();
    }
  };

  const locate = async () => {
    const op = ++gpsOp.current;
    setLocating(true);
    const fix = await getFix(Location.Accuracy.High);
    if (op !== gpsOp.current) return;
    setLocating(false);
    setGpsDenied(!fix);
    if (!fix) {
      const p = await Location.getForegroundPermissionsAsync();
      if (!p.granted) promptOpenSettings(t);
      return;
    }
    mapRef.current?.easeTo({ center: [fix.coord.longitude, fix.coord.latitude], zoom: 14.5 });
    await placePin(fix.coord, 'gps', fix.accuracyM, fix.timestamp);
  };

  useEffect(() => {
    // Keep a pin the driver already set (e.g. coming back from Settings).
    if (driverPin.source === 'default') locate();
    const id = setInterval(rerender, 30_000);
    return () => {
      clearInterval(id);
      gpsOp.current++;
    };
  }, []);

  const movePin = (lngLat: number[]) => {
    gpsOp.current++;
    setLocating(false);
    placePin({ latitude: lngLat[1], longitude: lngLat[0] }, 'manual');
  };

  const pinNeeded = driverPin.source === 'default';
  const stale = driverPin.source === 'gps' && driverPin.fixedAt != null && Date.now() - driverPin.fixedAt > STALE_MS;
  const lowAccuracy = driverPin.source === 'gps' && (driverPin.accuracyM ?? 0) > LOW_ACCURACY_M;
  const locStatus = locating
    ? t('home.locLocating')
    : pinNeeded
      ? gpsDenied ? t('home.locDenied') : t('home.locNeedsPin')
      : driverPin.source === 'manual'
        ? t('home.locManual')
        : stale
          ? t('home.locStale', { min: Math.floor((Date.now() - driverPin.fixedAt!) / 60000) })
          : lowAccuracy
            ? t('home.locLowAccuracy', { m: Math.round(driverPin.accuracyM!) })
            : t('home.locGps', { m: driverPin.accuracyM != null ? Math.round(driverPin.accuracyM) : '?', time: hhmm(driverPin.fixedAt!) });

  const pickPhoto = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { if (!perm.canAskAgain) promptOpenSettings(t); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
      setPhotoMimeType(result.assets[0].mimeType);
    }
  };

  const pickVideo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { if (!perm.canAskAgain) promptOpenSettings(t); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 0.6 });
    if (!result.canceled && result.assets[0]) {
      setVideoUri(result.assets[0].uri);
      setVideoMimeType(result.assets[0].mimeType);
    }
  };

  const selectCategory = (c: IssueCategoryId) => {
    setSelected((s) => (s === c ? null : c));
    setAgentDraft(null); // driver edited by hand: usta sees their words (review I-4)
    setSubissue(null);
  };

  const selectMobility = (m: RequestMobility) => {
    setMobility(m);
    // Switching back to "it runs" always resets to a plain repair
    // request — a stale tow_only/tow_and_repair pick from a moment ago
    // shouldn't survive un-toggling immobile.
    setRequestType(m === 'moves' ? 'repair' : 'tow_and_repair');
  };

  const submitRequest = async () => {
    if (submitting) return;
    // TR-03: never dispatch to the fallback coordinate — the driver must
    // have a GPS fix or have placed the pin themselves. Say so instead of
    // ignoring the tap (the button used to be silently disabled here).
    if (driverPin.source === 'default') {
      notify(t('home.locNeedsPin'));
      if (!locating) locate();
      return;
    }
    if (mobility === 'immobile' && requestType === 'tow_only' && !dropoffAddress.trim()) {
      notify(t('home.towDropoffLabel'));
      return;
    }
    // Nothing here is forced — categoryId/subissueId stay null if the
    // driver just taps REQUEST HELP with no detail, same as a real
    // breakdown call where the driver often doesn't know the cause.
    // Category/subissue are also irrelevant once immobile (nothing to
    // diagnose before a tow — jobsRepository.requestHelp() nulls them
    // server-side regardless, this just keeps them out of the local draft).
    currentRequest.mobility = mobility;
    currentRequest.requestType = requestType;
    currentRequest.categoryId = mobility === 'moves' ? selected : null;
    currentRequest.subissueId = mobility === 'moves' ? subissue : null;
    currentRequest.description = description.trim();
    currentRequest.hasPhoto = !!photoUri;
    currentRequest.hasVideo = !!videoUri;
    currentRequest.blockingTraffic = blockingTraffic;
    currentRequest.photoUri = photoUri;
    currentRequest.photoMimeType = photoMimeType;
    currentRequest.videoUri = videoUri;
    currentRequest.videoMimeType = videoMimeType;
    currentRequest.dropoffAddress = requestType === 'tow_only' ? dropoffAddress.trim() : '';
    currentRequest.descriptionTr = agentDraft?.descriptionTr || undefined;
    currentRequest.safetyFlags = agentDraft?.safetyFlags.length ? agentDraft.safetyFlags : undefined;
    setSubmitting(true);
    try {
      // requestHelp() uploads any attached photo/video to Storage and
      // writes the real paths onto the job row (jobs.photos/videos).
      await jobsRepository.requestHelp();
      setAgentDraft(null);
      navigation.navigate('Matching');
    } catch {
      notify(t('auth.genericError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen navigation={navigation}>
      <KeyboardAvoidingView style={styles.stage} behavior={Platform.OS === 'ios' ? 'padding' : 'height'} onLayout={(e) => setStageHeight(e.nativeEvent.layout.height)}>
        <View style={StyleSheet.absoluteFill}>
          <Map style={StyleSheet.absoluteFill} mapStyle={MAP_STYLE} attribution onPress={(e) => movePin(e.nativeEvent.lngLat)}>
            <MapCamera
              ref={mapRef}
              initialViewState={{
                center: [driverCoord.longitude, driverCoord.latitude],
                zoom: pinNeeded ? 11 : 14.5,
                padding: { top: 64, right: 16, bottom: Math.max(0, stageHeight - sheetTop), left: 16 },
              }}
            />
            <ViewAnnotation id="driver-pin" lngLat={[driverCoord.longitude, driverCoord.latitude]} draggable onDragEnd={(e) => movePin(e.nativeEvent.lngLat)}>
              <View accessibilityLabel={t('home.pinTitle')} style={styles.pin} />
            </ViewAnnotation>
          </Map>
        </View>
        <View style={[styles.controls, isRTL && styles.rowReverse]}>
          <Pressable style={styles.gearBtn} accessibilityRole="button" accessibilityLabel={t('settings.title')} onPress={() => navigation.navigate('Settings', { role: 'driver' })}>
            <Gear size={22} />
          </Pressable>
          <View style={{ flex: 1 }} />
          <Pressable style={styles.gearBtn} accessibilityRole="button" accessibilityLabel={t('repairHistory.title')} onPress={() => navigation.navigate('RepairHistory')}>
            <Clock size={22} />
          </Pressable>
          <LangButton />
        </View>
        {agentsEnabled() && (
          <AssistantFab role="driver" initialY={sheetTop - 92} open={botOpen} onOpenChange={setBotOpen} title={t('agent.title')}>
            <IntakeAssistant onApply={applyDraft} />
          </AssistantFab>
        )}
        <View style={[styles.sheet, { top: sheetTop }]}>
          <View style={styles.grab} />
          <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
            <Rise i={2}>
              <Pressable style={[styles.locbox, isRTL && styles.rowReverse]} onPress={locate} disabled={locating}>
                <View style={styles.locDot}>
                  <Pin size={18} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.locTitle, { textAlign: isRTL ? 'right' : 'left' }]}>{pinNeeded ? t('home.locDragHint') : driverPinLabel()}</Text>
                  <Text style={[styles.locSub, { textAlign: isRTL ? 'right' : 'left' }, (pinNeeded || stale || lowAccuracy) && styles.locWarn]}>{locStatus}</Text>
                </View>
                <Text style={styles.locAction}>{t('home.locUseGps')}</Text>
              </Pressable>
            </Rise>

            <Rise i={3}>
              <Text style={[styles.sectionLabel, { textAlign: isRTL ? 'right' : 'left' }]}>{t('home.mobilityQuestion')}</Text>
              <Segmented value={mobility} onChange={selectMobility} options={[
                { value: 'moves', label: t('home.mobilityMoves') },
                { value: 'immobile', label: t('home.mobilityImmobile') },
              ]} />
            </Rise>

            {mobility === 'immobile' && (
              <Rise y={-8}>
                <Text style={[styles.subSectionLabel, { textAlign: isRTL ? 'right' : 'left' }]}>{t('home.towChoiceLabel')}</Text>
                <View style={[styles.chips, isRTL && styles.rowReverse]}>
                  <Pressable
                    style={[styles.subPill, requestType === 'tow_only' && styles.subPillSelected]}
                    onPress={() => setRequestType('tow_only')}
                  >
                    <Text style={[styles.subPillText, requestType === 'tow_only' && styles.subPillTextSelected]}>{t('home.towOnlyLabel')}</Text>
                  </Pressable>
                  <Pressable
                    style={[styles.subPill, requestType === 'tow_and_repair' && styles.subPillSelected]}
                    onPress={() => setRequestType('tow_and_repair')}
                  >
                    <Text style={[styles.subPillText, requestType === 'tow_and_repair' && styles.subPillTextSelected]}>{t('home.towAndRepairLabel')}</Text>
                  </Pressable>
                </View>
                {requestType === 'tow_only' && (
                  <View style={{ marginTop: 10 }}>
                    <Text style={styles.subSectionLabel}>{t('home.towDropoffLabel')}</Text>
                    <TextInput
                      style={[styles.dropoffInput, { textAlign: isRTL ? 'right' : 'left' }]}
                      value={dropoffAddress}
                      onChangeText={setDropoffAddress}
                      placeholder={t('home.towDropoffPlaceholder')}
                      placeholderTextColor={colors.line}
                    />
                  </View>
                )}
              </Rise>
            )}

            {mobility === 'moves' && (
              <>
                <Rise i={6}>
                  <Text style={styles.sectionLabel}>{t('home.sectionLabel')}</Text>
                  <View style={[styles.categories, isRTL && styles.rowReverse]}>
                    {issueCategoryIds.map((c) => (
                        <Pressable
                          key={c}
                          accessibilityRole="button"
                          accessibilityState={{ selected: selected === c }}
                          style={[styles.category, selected === c && styles.pillSelected]}
                          onPress={() => selectCategory(c)}
                        >
                          <CategoryIcon category={c} selected={selected === c} />
                          <Text style={[styles.pillText, selected === c && styles.pillTextSelected]}>{t(`category.${c}`)}</Text>
                        </Pressable>
                    ))}
                  </View>
                </Rise>

                {selected && (
                  <Rise key={selected} y={-8}>
                    <Text style={styles.subSectionLabel}>{t('home.subSectionLabel')}</Text>
                    <View style={styles.chips}>
                      <Pressable
                        style={[styles.subPill, subissue === null && styles.subPillSelected]}
                        onPress={() => setSubissue(null)}
                      >
                        <Text style={[styles.subPillText, subissue === null && styles.subPillTextSelected]}>{t('issue.notSure')}</Text>
                      </Pressable>
                      {subissueIdsByCategory[selected].map((s) => (
                        <Pressable
                          key={s}
                          style={[styles.subPill, subissue === s && styles.subPillSelected]}
                          onPress={() => { setSubissue((cur) => (cur === s ? null : s)); setAgentDraft(null); }}
                        >
                          <Text style={[styles.subPillText, subissue === s && styles.subPillTextSelected]}>{t(`issue.${selected}.${s}`)}</Text>
                        </Pressable>
                      ))}
                    </View>
                  </Rise>
                )}
              </>
            )}

            <Pressable style={styles.detailsToggle} accessibilityRole="button" accessibilityState={{ expanded: detailsOpen }} onPress={() => setDetailsOpen((o) => !o)}>
              <Text style={styles.link}>{detailsOpen ? t('home.hideDetailsLink') : t('home.addDetailsLink')}</Text>
            </Pressable>

            {detailsOpen && (
              <Rise y={-8} style={styles.detailsCard}>
                <Text style={styles.label}>{t('home.whatHappened')}</Text>
                <TextInput
                  style={[styles.textArea, { textAlign: isRTL ? 'right' : 'left' }]}
                  value={description}
                  onChangeText={(v) => { setDescription(v); setAgentDraft(null); }}
                  placeholder={t('home.descriptionPlaceholder')}
                  placeholderTextColor={colors.line}
                  multiline
                  numberOfLines={3}
                />

                <View style={[styles.attachRow, isRTL && styles.rowReverse]}>
                  <AttachButton label={photoUri ? t('home.photoAttached') : t('home.addPhoto')} uri={photoUri} onPick={pickPhoto} />
                  <AttachButton label={videoUri ? t('home.videoAttached') : t('home.addVideo')} uri={videoUri} isVideo onPick={pickVideo} />
                </View>

                <View style={[styles.switchRow, isRTL && styles.rowReverse]}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.label}>{t('home.blockingTraffic')}</Text>
                    <Text style={styles.mutedTiny}>{t('home.blockingTrafficNote')}</Text>
                  </View>
                  <Switch
                    value={blockingTraffic}
                    onValueChange={setBlockingTraffic}
                    trackColor={{ false: colors.line, true: colors.accent }}
                    thumbColor="#fff"
                  />
                </View>
              </Rise>
            )}

          </ScrollView>
          <View style={styles.footer}>
            <Text style={styles.summary}>
              {mobility === 'immobile'
                ? t(requestType === 'tow_only' ? 'home.sosSubTowOnly' : 'home.sosSubTowAndRepair')
                : selected ? t('home.sosSubSelected', { category: t(`category.${selected}`) }) : t('home.sosSubDefault')}
            </Text>
            <Button label={t('home.sosLabel')} size="lg" block loading={submitting} onPress={submitRequest} icon={<Siren size={22} />} />
            <Text style={styles.centerNote}>{t('home.centerNote')}</Text>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pin: { width: 22, height: 22, borderRadius: 11, borderWidth: 3, borderColor: '#fff', backgroundColor: '#2a6df5' },
  stage: { flex: 1, backgroundColor: colors.canvas },
  controls: { position: 'absolute', top: 12, left: 16, right: 16, flexDirection: 'row', gap: 8, alignItems: 'center' },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.paper, borderTopLeftRadius: 26, borderTopRightRadius: 26, ...shadow.float },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginTop: 10, marginBottom: 14 },
  scroll: { paddingHorizontal: 16, paddingBottom: 20, gap: 16 },
  footer: { paddingHorizontal: 16, paddingVertical: 12, gap: 8, borderTopWidth: 1, borderTopColor: colors.panelLine },
  summary: { fontFamily: fonts.bodySemi, fontSize: 13, color: colors.ink, textAlign: 'center' },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  category: { flexBasis: '22%', flexGrow: 1, minHeight: 84, padding: 6, borderRadius: 14, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.panelLine, alignItems: 'center', justifyContent: 'center', gap: 6 },
  detailsToggle: { minHeight: 44, justifyContent: 'center', borderRadius: 12, backgroundColor: colors.panel },
  rowReverse: { flexDirection: 'row-reverse' },
  gearBtn: { width: 48, height: 48, borderRadius: 14, backgroundColor: colors.paper, alignItems: 'center', justifyContent: 'center', ...shadow.float },
  locbox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderWidth: 1, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff' },
  locTitle: { fontWeight: '600', color: colors.ink },
  locSub: { color: colors.muted, fontSize: 12 },
  locWarn: { color: colors.accentDark, fontWeight: '600' },
  locAction: { fontSize: 12, fontWeight: '700', color: colors.accentDark },
  locDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' },
  centerNote: { textAlign: 'center', fontSize: 12, color: colors.muted },
  sectionLabel: { fontFamily: fonts.displayBold, color: colors.ink, fontSize: 19, marginBottom: 8 },
  subSectionLabel: { color: colors.muted, fontSize: 12, marginBottom: 8, marginTop: -6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pillSelected: { backgroundColor: colors.ink },
  pillText: { fontSize: 12, fontFamily: fonts.bodySemi, color: colors.ink, textAlign: 'center' },
  pillTextSelected: { color: '#fff' },
  subPill: { minHeight: 44, justifyContent: 'center', borderWidth: 1.5, borderColor: colors.panelLine, borderRadius: radii.pill, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: colors.panel },
  subPillSelected: { borderColor: colors.accentDark, backgroundColor: colors.accent },
  subPillText: { fontSize: 12, fontWeight: '600', color: colors.ink },
  subPillTextSelected: { color: '#fff' },
  dropoffInput: { height: 46, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', paddingHorizontal: 14, color: colors.ink, fontSize: 13 },
  link: { textAlign: 'center', fontSize: 12, color: colors.muted, textDecorationLine: 'underline' },
  detailsCard: { gap: 12, padding: 14, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.lg, backgroundColor: colors.panel },
  label: { fontSize: 12, color: colors.muted, fontWeight: '600' },
  mutedTiny: { color: colors.muted, fontSize: 11 },
  textArea: { minHeight: 64, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.md, backgroundColor: '#fff', padding: 12, color: colors.ink, fontSize: 13, textAlignVertical: 'top' },
  attachRow: { flexDirection: 'row', gap: 10 },
  attachBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 56, borderWidth: 2, borderColor: colors.line, borderStyle: 'dashed', borderRadius: radii.md, backgroundColor: '#fff', padding: 10 },
  attachThumb: { width: 36, height: 36, borderRadius: 9, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' },
  attachLabel: { fontSize: 11, color: colors.ink, fontWeight: '600', flex: 1 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingTop: 4, borderTopWidth: 1, borderStyle: 'dashed', borderColor: colors.panelLine },
});

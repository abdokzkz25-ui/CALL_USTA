import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useReducer, useRef, useState } from 'react';
import { Animated, Image, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import MapView, { Marker, MapPressEvent, MarkerDragStartEndEvent } from 'react-native-maps';
import { RootStackParamList } from '../navigation/types';
import { Screen } from '../components/ui';
import { Breathe, Bump, Ripple, Rise, usePressScale } from '../components/Motion';
import { Pin, Siren, Camera, Mic, Check, Gear, Clock } from '../components/Icon';
import { colors, radii } from '../theme';
import { currentRequest, RequestMobility, RequestType, Coord, driverCoord, driverPin, driverPinLabel, setDriverPin } from '../data/fixtures';
import { getFix, reverseGeocodeLabel } from '../lib/location';
import { issueCategoryIds, subissueIdsByCategory, IssueCategoryId } from '../data/issues';
import { jobsRepository } from '../data/jobsRepository';
import { notify } from '../components/Toast';
import { useI18n } from '../i18n';

type Props = NativeStackScreenProps<RootStackParamList, 'Home'>;

// Above this the fix could be on the wrong carriageway or the service road.
const LOW_ACCURACY_M = 100;
const STALE_MS = 5 * 60 * 1000;
const hhmm = (ms: number) => {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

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
  const sosPress = usePressScale(0.94);
  // driverPin lives in fixtures (read by Matching/Tracking/requestHelp);
  // this just re-renders when it changes, and every 30 s for staleness.
  const [, rerender] = useReducer((x: number) => x + 1, 0);
  const [locating, setLocating] = useState(false);
  const [gpsDenied, setGpsDenied] = useState(false);
  const mapRef = useRef<MapView>(null);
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
    if (!fix) return;
    mapRef.current?.animateToRegion({ ...fix.coord, latitudeDelta: 0.01, longitudeDelta: 0.01 });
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

  const movePin = (e: MapPressEvent | MarkerDragStartEndEvent) => {
    gpsOp.current++;
    setLocating(false);
    placePin(e.nativeEvent.coordinate, 'manual');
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
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.6 });
    if (!result.canceled && result.assets[0]) {
      setPhotoUri(result.assets[0].uri);
      setPhotoMimeType(result.assets[0].mimeType);
    }
  };

  const pickVideo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 0.6 });
    if (!result.canceled && result.assets[0]) {
      setVideoUri(result.assets[0].uri);
      setVideoMimeType(result.assets[0].mimeType);
    }
  };

  const selectCategory = (c: IssueCategoryId) => {
    setSelected((s) => (s === c ? null : c));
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
    setSubmitting(true);
    try {
      // requestHelp() uploads any attached photo/video to Storage and
      // writes the real paths onto the job row (jobs.photos/videos).
      await jobsRepository.requestHelp();
      navigation.navigate('Matching');
    } catch {
      notify(t('auth.genericError'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Screen navigation={navigation}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Rise style={[styles.brand, isRTL && styles.rowReverse]}>
          <View style={{ flex: 1, alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
            <Pressable style={styles.gearBtn} onPress={() => navigation.navigate('RepairHistory')} hitSlop={10}>
              <Clock size={18} color={colors.muted} />
            </Pressable>
          </View>
          <View style={{ alignItems: 'center' }}>
            <Text style={styles.wordmark}>{t('home.wordmark')}</Text>
            <Text style={styles.tag}>{t('home.tag')}</Text>
          </View>
          <View style={{ flex: 1, alignItems: isRTL ? 'flex-start' : 'flex-end' }}>
            <Pressable style={styles.gearBtn} onPress={() => navigation.navigate('Settings', { role: 'driver' })} hitSlop={10}>
              <Gear size={18} color={colors.muted} />
            </Pressable>
          </View>
        </Rise>

        <Rise i={1} style={styles.mapWrap}>
          <MapView
            ref={mapRef}
            style={StyleSheet.absoluteFill}
            initialRegion={{ ...driverCoord, latitudeDelta: pinNeeded ? 0.08 : 0.01, longitudeDelta: pinNeeded ? 0.08 : 0.01 }}
            onPress={movePin}
          >
            <Marker coordinate={{ ...driverCoord }} title={t('home.pinTitle')} draggable onDragEnd={movePin} pinColor="#2a6df5" />
          </MapView>
        </Rise>
        <Rise i={2}>
          <Pressable style={[styles.locbox, isRTL && styles.rowReverse]} onPress={locate} disabled={locating}>
            <View style={styles.locDot}>
              <Ripple size={34} count={1} duration={2000} scaleTo={1.7} borderWidth={2} />
              <Pin size={18} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.locTitle}>{pinNeeded ? t('home.locDragHint') : driverPinLabel()}</Text>
              <Text style={[styles.locSub, (pinNeeded || stale || lowAccuracy) && styles.locWarn]}>{locStatus}</Text>
            </View>
            <Text style={styles.locAction}>{t('home.locUseGps')}</Text>
          </Pressable>
        </Rise>

        <Rise i={3}>
          <Text style={styles.sectionLabel}>{t('home.mobilityQuestion')}</Text>
          <View style={[styles.chips, { marginBottom: 4 }]}>
            <Pressable style={[styles.pill, mobility === 'moves' && styles.pillSelected]} onPress={() => selectMobility('moves')}>
              <Text style={[styles.pillText, mobility === 'moves' && styles.pillTextSelected]}>{t('home.mobilityMoves')}</Text>
            </Pressable>
            <Pressable style={[styles.pill, mobility === 'immobile' && styles.pillSelected]} onPress={() => selectMobility('immobile')}>
              <Text style={[styles.pillText, mobility === 'immobile' && styles.pillTextSelected]}>{t('home.mobilityImmobile')}</Text>
            </Pressable>
          </View>
        </Rise>

        {mobility === 'immobile' && (
          <Rise y={-8}>
            <Text style={styles.subSectionLabel}>{t('home.towChoiceLabel')}</Text>
            <View style={styles.chips}>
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
                  style={styles.dropoffInput}
                  value={dropoffAddress}
                  onChangeText={setDropoffAddress}
                  placeholder={t('home.towDropoffPlaceholder')}
                  placeholderTextColor={colors.line}
                />
              </View>
            )}
          </Rise>
        )}

        <Rise i={4} style={styles.sosWrap}>
          <Ripple size={220} />
          <Breathe>
            <Animated.View style={sosPress.style}>
              <Pressable
                style={[styles.sos, pinNeeded && { opacity: 0.7 }]}
                onPress={submitRequest}
                onPressIn={sosPress.onPressIn}
                onPressOut={sosPress.onPressOut}
                disabled={submitting}
              >
                <Siren />
                <Text style={styles.sosLabel}>{t('home.sosLabel')}</Text>
                <Text style={styles.sosSub}>
                  {mobility === 'immobile'
                    ? t(requestType === 'tow_only' ? 'home.sosSubTowOnly' : 'home.sosSubTowAndRepair')
                    : selected
                      ? t('home.sosSubSelected', { category: t(`category.${selected}`) })
                      : t('home.sosSubDefault')}
                </Text>
              </Pressable>
            </Animated.View>
          </Breathe>
        </Rise>
        <Rise i={5}><Text style={styles.centerNote}>{t('home.centerNote')}</Text></Rise>

        <View style={[styles.row, isRTL && styles.rowReverse]}>
          <Pressable style={styles.iconBox} onPress={() => setDetailsOpen((o) => !o)}>
            <Camera />
          </Pressable>
          <Pressable style={styles.iconBox}>
            <Mic />
          </Pressable>
        </View>

        {mobility === 'moves' && (
          <>
            <Rise i={6}>
              <Text style={styles.sectionLabel}>{t('home.sectionLabel')}</Text>
              <View style={styles.chips}>
                {issueCategoryIds.map((c) => (
                  <Bump key={c} trigger={selected === c}>
                    <Pressable
                      style={[styles.pill, selected === c && styles.pillSelected]}
                      onPress={() => selectCategory(c)}
                    >
                      <Text style={[styles.pillText, selected === c && styles.pillTextSelected]}>{t(`category.${c}`)}</Text>
                    </Pressable>
                  </Bump>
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
                      onPress={() => setSubissue((cur) => (cur === s ? null : s))}
                    >
                      <Text style={[styles.subPillText, subissue === s && styles.subPillTextSelected]}>{t(`issue.${selected}.${s}`)}</Text>
                    </Pressable>
                  ))}
                </View>
              </Rise>
            )}
          </>
        )}

        <Pressable onPress={() => setDetailsOpen((o) => !o)}>
          <Text style={styles.link}>{detailsOpen ? t('home.hideDetailsLink') : t('home.addDetailsLink')}</Text>
        </Pressable>

        {detailsOpen && (
          <Rise y={-8} style={styles.detailsCard}>
            <Text style={styles.label}>{t('home.whatHappened')}</Text>
            <TextInput
              style={[styles.textArea, { textAlign: isRTL ? 'right' : 'left' }]}
              value={description}
              onChangeText={setDescription}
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

        <Text style={styles.link}>{t('home.scheduleInstead')}</Text>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 20, paddingBottom: 40, gap: 16 },
  brand: { alignItems: 'center', gap: 2, paddingTop: 24, paddingBottom: 8, flexDirection: 'row' },
  rowReverse: { flexDirection: 'row-reverse' },
  gearBtn: { padding: 6 },
  wordmark: { fontSize: 22, fontWeight: '700', letterSpacing: 1, color: colors.ink },
  tag: { fontSize: 14, color: colors.accentDark },
  locbox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderWidth: 2, borderColor: colors.line, borderStyle: 'dashed', borderRadius: radii.md, backgroundColor: '#fff' },
  locTitle: { fontWeight: '600', color: colors.ink },
  locSub: { color: colors.muted, fontSize: 12 },
  locWarn: { color: colors.accentDark, fontWeight: '600' },
  locAction: { fontSize: 12, fontWeight: '700', color: colors.accentDark },
  mapWrap: { height: 180, borderRadius: radii.lg, borderWidth: 2, borderColor: colors.panelLine, overflow: 'hidden' },
  sosWrap: { width: 220, height: 220, alignSelf: 'center', marginVertical: 8 },
  sos: {
    width: 220, height: 220, borderRadius: 110, backgroundColor: colors.accent,
    borderWidth: 3, borderColor: colors.ink, alignItems: 'center', justifyContent: 'center',
    gap: 8,
  },
  locDot: { width: 34, height: 34, borderRadius: 17, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center' },
  sosLabel: { color: '#fff', fontWeight: '700', fontSize: 17, letterSpacing: 0.5 },
  sosSub: { color: '#fff', fontSize: 11, textAlign: 'center', paddingHorizontal: 24, opacity: 0.9 },
  centerNote: { textAlign: 'center', fontSize: 12, color: colors.muted },
  row: { flexDirection: 'row', gap: 8, justifyContent: 'center' },
  iconBox: { width: 44, height: 44, borderRadius: 12, borderWidth: 2.5, borderColor: colors.line, borderStyle: 'dashed', backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  sectionLabel: { fontStyle: 'italic', color: colors.muted, fontSize: 14, marginBottom: 8 },
  subSectionLabel: { color: colors.muted, fontSize: 12, marginBottom: 8, marginTop: -6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  pill: { borderWidth: 2, borderColor: colors.ink, borderRadius: radii.pill, paddingVertical: 8, paddingHorizontal: 14 },
  pillSelected: { backgroundColor: colors.ink },
  pillText: { fontSize: 13, fontWeight: '600', color: colors.ink },
  pillTextSelected: { color: '#fff' },
  subPill: { borderWidth: 1.5, borderColor: colors.panelLine, borderRadius: radii.pill, paddingVertical: 6, paddingHorizontal: 12, backgroundColor: colors.panel },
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

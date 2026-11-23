import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useEffect, useRef, useState } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { RootStackParamList } from '../navigation/types';
import { Button, Screen, Segmented, SelectTile } from '../components/ui';
import { BackArrow, TowTruck, Truck, Wrench } from '../components/Icon';
import { AnimatedMark } from '../components/welcome/AnimatedMark';
import { WelcomeMap } from '../components/welcome/WelcomeMap';
import { WelcomeSceneView } from '../components/welcome/WelcomeScene';
import { ease, isReduceMotion } from '../components/Motion';
import { colors, fonts, shadow } from '../theme';
import { useI18n, languages } from '../i18n';
import { authTarget, ctaRoleKey, sceneFor, type UstaService, type WelcomeRole } from '../lib/welcomeChoice';

type Props = NativeStackScreenProps<RootStackParamList, 'Welcome'>;

// Sol welcome: illustrated map on top (logo intro plays on it), a sheet with
// two role tiles below. Picking a tile only selects it — the map scene and the
// CTA react; "Devam et" opens Auth once the choice is complete.
export default function WelcomeScreen({ navigation }: Props) {
  const { t, lang, setLang, isRTL } = useI18n();
  const { width } = useWindowDimensions();
  const [role, setRole] = useState<WelcomeRole | null>(null);
  const [service, setService] = useState<UstaService | null>(null);
  // Intro plays once per mount; coming back from Auth keeps the selection.
  const [playKey] = useState(1);

  const picked = useRef(new Animated.Value(0)).current; // logo card → top-left
  const svcOpen = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const d = isReduceMotion() ? 0 : 1;
    Animated.timing(picked, { toValue: role ? 1 : 0, duration: 450 * d, easing: ease, useNativeDriver: true }).start();
    Animated.timing(svcOpen, { toValue: role === 'usta' ? 1 : 0, duration: 250 * d, easing: ease, useNativeDriver: false }).start();
  }, [role, picked, svcOpen]);

  const mapH = (width * 384) / 390;
  const scene = sceneFor(role, service);
  const target = authTarget(role, service);
  const roleKey = ctaRoleKey(role, service);
  const ctaLabel = roleKey ? t('welcome.continue', { role: t(roleKey) }) : role ? t('welcome.pickService') : t('welcome.pickRole');
  const caption = { idle: t('welcome.chip'), driver: t('welcome.scnDriver'), repair: t('welcome.scnRepair'), tow: t('welcome.scnTow'), both: t('welcome.scnBoth') }[scene];
  const align = isRTL ? 'right' : 'left';

  const pickRole = (r: WelcomeRole) => {
    setRole(r);
    if (r === 'driver') setService(null);
  };

  const cardShift = {
    transform: [
      { translateX: picked.interpolate({ inputRange: [0, 1], outputRange: [0, (isRTL ? 1 : -1) * (width / 2 - 70)] }) },
      { translateY: picked.interpolate({ inputRange: [0, 1], outputRange: [0, -mapH * 0.1] }) },
      { scale: picked.interpolate({ inputRange: [0, 1], outputRange: [1, 0.5] }) },
    ],
  };

  return (
    <Screen navigation={navigation}>
      <View style={styles.fill}>
        <View style={[styles.map, { height: mapH + 40 }]}>
          <WelcomeMap width={width} playKey={playKey} routeOn={!role} />
          <WelcomeSceneView scene={scene} width={width} />
        </View>

        <View style={[styles.langBar, shadow.float, isRTL && { flexDirection: 'row-reverse' }]} accessibilityRole="radiogroup">
          {languages.map((l) => (
            <Pressable key={l.code} onPress={() => setLang(l.code)} accessibilityRole="radio" accessibilityState={{ selected: lang === l.code }}
              style={[styles.langOpt, lang === l.code && styles.langOn]}>
              <Text style={[styles.langText, lang === l.code && { color: colors.paper }]} numberOfLines={1}>{l.nativeName}</Text>
            </Pressable>
          ))}
        </View>

        <Animated.View style={[styles.logoCard, shadow.float, { top: mapH * 0.2 }, cardShift]}>
          <AnimatedMark size={64} playKey={playKey} />
        </Animated.View>

        {/* Hidden while the sheet is raised for the Usta question (mockup .svc-open). */}
        <Animated.View style={[styles.pill, shadow.float, { top: mapH - 52, opacity: svcOpen.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }) }, isRTL ? { right: 16 } : { left: 16 }]}>
          <View style={styles.live} />
          <Text style={styles.pillText} numberOfLines={1}>{caption}</Text>
        </Animated.View>

        <Animated.View style={[styles.sheet, { top: svcOpen.interpolate({ inputRange: [0, 1], outputRange: [mapH - 4, mapH * 0.88] }) }]}>
          <View style={styles.grab} />
          <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.sheetBody} showsVerticalScrollIndicator={false}>
            <Text style={[styles.h1, { textAlign: align }]}>{t('welcome.tag')}</Text>
            <Text style={[styles.sub, { textAlign: align }]}>{t('welcome.sub')}</Text>

            <View style={[styles.tiles, isRTL && { flexDirection: 'row-reverse' }]}>
              <SelectTile
                label={t('welcome.driverTitle')} sub={t('welcome.driverTileSub')} selected={role === 'driver'} onPress={() => pickRole('driver')}
                icon={(on) => <Truck size={24} color={on ? colors.accent : colors.ink} />}
              />
              <SelectTile
                label={t('welcome.ustaTitle')} sub={t('welcome.ustaTileSub')} selected={role === 'usta'} onPress={() => pickRole('usta')}
                icon={(on) => <Wrench size={22} color={on ? colors.accent : colors.ink} />}
              />
            </View>

            <Animated.View
              pointerEvents={role === 'usta' ? 'auto' : 'none'}
              style={{ opacity: svcOpen, maxHeight: svcOpen.interpolate({ inputRange: [0, 1], outputRange: [0, 160] }), overflow: 'hidden' }}
            >
              <Text style={[styles.question, { textAlign: align }]}>{t('welcome.serviceQuestion')}</Text>
              <Segmented<UstaService>
                value={service}
                onChange={setService}
                options={[
                  { value: 'repair', label: t('welcome.svcRepair'), icon: (on) => <Wrench size={18} color={on ? colors.accent : colors.ink} /> },
                  { value: 'tow', label: t('welcome.svcTow'), icon: (on) => <TowTruck size={22} color={on ? colors.accent : colors.ink} /> },
                  { value: 'both', label: t('welcome.svcBoth'), icon: (on) => (
                    <View style={{ flexDirection: 'row', gap: 2 }}>
                      <Wrench size={16} color={on ? colors.accent : colors.ink} />
                      <TowTruck size={18} color={on ? colors.accent : colors.ink} />
                    </View>
                  ) },
                ]}
              />
            </Animated.View>
          </ScrollView>
          {/* Pinned under the thumb, whatever the text length (mockup .sheet-foot). */}
          <View style={styles.foot}>
            <Button
              variant="primary" size="lg" block iconAfter disabled={!target} label={ctaLabel}
              icon={target ? <View style={{ transform: [{ scaleX: isRTL ? 1 : -1 }] }}><BackArrow size={20} color={colors.accentInk} /></View> : undefined}
              onPress={() => target && navigation.navigate('Auth', target)}
            />
            <Text style={styles.fleet}>{t('welcome.fleetLink')}</Text>
          </View>
        </Animated.View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  map: { position: 'absolute', left: 0, right: 0, top: 0, overflow: 'hidden', backgroundColor: colors.canvas },
  langBar: {
    position: 'absolute', top: 10, left: 16, right: 16, flexDirection: 'row', gap: 2, padding: 4,
    borderRadius: 16, backgroundColor: colors.paper,
  },
  langOpt: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  langOn: { backgroundColor: colors.ink },
  langText: { fontFamily: fonts.bodySemi, fontSize: 12.5, color: colors.ink },
  logoCard: {
    position: 'absolute', alignSelf: 'center', backgroundColor: '#fff', borderRadius: 24,
    paddingVertical: 16, paddingHorizontal: 26,
  },
  pill: {
    position: 'absolute', height: 40, paddingHorizontal: 14, borderRadius: 999, backgroundColor: colors.paper,
    flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: '86%',
  },
  live: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.signal },
  pillText: { fontFamily: fonts.bodySemi, fontSize: 13.5, color: colors.ink, flexShrink: 1 },
  sheet: {
    position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.paper,
    borderTopLeftRadius: 26, borderTopRightRadius: 26, ...shadow.float,
  },
  grab: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, marginTop: 10, marginBottom: 8 },
  sheetBody: { paddingHorizontal: 16, paddingBottom: 16 },
  h1: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30, color: colors.ink, letterSpacing: -0.4 },
  sub: { fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 6, marginBottom: 16 },
  tiles: { flexDirection: 'row', gap: 10 },
  question: { fontFamily: fonts.bodySemi, fontSize: 12, letterSpacing: 0.7, textTransform: 'uppercase', color: colors.muted, marginTop: 16, marginBottom: 8 },
  foot: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, borderTopWidth: 1, borderTopColor: colors.panelLine, backgroundColor: colors.paper },
  fleet: { fontFamily: fonts.body, fontSize: 12.5, color: colors.muted, textAlign: 'center', marginTop: 12 },
});

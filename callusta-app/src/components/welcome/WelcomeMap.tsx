import { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import Svg, { G, Line, Path, Rect } from 'react-native-svg';
import { colors } from '../../theme';
import { ease, isReduceMotion } from '../Motion';
import { Truck } from '../Icon';

// Illustrated welcome map (mockup #world, no place labels — the app launches
// everywhere). Drawn in a 390×384 space, same as WelcomeSceneView, so the two
// stack exactly. The world art is in mockup map units: screen = (p + (40,120)) × 0.3611.

const AnimatedPath = Animated.createAnimatedComponent(Path);
const ROUTE = 'M40 700C200 690 330 650 470 650S760 640 1000 575';
// The route sampled into 390×384 space (the truck follows these points).
const ROUTE_PTS = [
  [28.9, 296.1], [62.4, 292.8], [93.9, 288.2], [124.3, 283.4], [154.1, 279.6], [184.2, 278.0],
  [215.2, 277.5], [248.4, 275.3], [285.3, 270.6], [327.2, 262.8], [375.5, 251.0],
];
const STOPS = ROUTE_PTS.map((_, i) => i / (ROUTE_PTS.length - 1));

const streets: { k: string; x1: number; y1: number; x2: number; y2: number; w: number }[] = [];
for (let k = 0; k < 62; k++) streets.push({ k: `v${k}`, x1: -800 + k * 44, y1: -800, x2: -640 + k * 44, y2: 1800, w: k % 5 ? 4 : 8 });
for (let k = 0; k < 56; k++) streets.push({ k: `h${k}`, x1: -800, y1: -760 + k * 50, x2: 1800, y2: -940 + k * 50, w: k % 4 ? 4 : 8 });

/** `routeOn` = the intro route + truck are visible (hidden once a role is picked). */
export function WelcomeMap({ width, playKey, routeOn }: { width: number; playKey: number; routeOn: boolean }) {
  const draw = useRef(new Animated.Value(0)).current;
  const drive = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (isReduceMotion()) { draw.setValue(1); drive.setValue(1); return; }
    draw.setValue(0); drive.setValue(0);
    const a = Animated.parallel([
      Animated.timing(draw, { toValue: 1, duration: 1200, delay: 1250, easing: ease, useNativeDriver: false }),
      Animated.timing(drive, { toValue: 1, duration: 1150, delay: 1250, easing: ease, useNativeDriver: false }),
    ]);
    a.start();
    return () => a.stop();
  }, [playKey, draw, drive]);

  useEffect(() => {
    Animated.timing(fade, { toValue: routeOn ? 1 : 0, duration: isReduceMotion() ? 0 : 400, useNativeDriver: false }).start();
  }, [routeOn, fade]);

  const height = (width * 384) / 390;
  const tx = drive.interpolate({ inputRange: STOPS, outputRange: ROUTE_PTS.map((p) => (p[0] / 390) * width) });
  const ty = drive.interpolate({ inputRange: STOPS, outputRange: ROUTE_PTS.map((p) => (p[1] / 390) * width) });
  const truck = 0.07 * width;

  return (
    <>
      <Svg width={width} height={height} viewBox="0 0 390 384">
        <G transform="scale(0.3611) translate(40 120)">
          <Rect x={-800} y={-800} width={2600} height={3600} fill={colors.canvas} />
          <G stroke={colors.paper} strokeLinecap="round">
            {streets.map((s) => <Line key={s.k} x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} strokeWidth={s.w} />)}
          </G>
          <Path fill={colors.panel} d="M-800 -800H250C230-200 110 70-800 120Z" />
          <Path fill={colors.panel} d="M880-800H1800V80C1400 120 1080 40 960-60 900-120 880-400 880-800Z" />
          <Path fill={colors.panel} d="M820 470C920 430 1150 450 1800 500V780C1300 820 1000 770 880 650Z" />
          <Path fill={colors.panel} d="M-800 400C-500 380-250 420-150 520-120 600-500 640-800 640Z" />
          <Rect x={560} y={40} width={300} height={190} rx={8} fill={colors.panel} stroke={colors.line} strokeWidth={2} />
          <Path d="M-800 780C-200 700 250 650 500 690S900 700 1800 600" fill="none" stroke={colors.line} strokeWidth={20} />
          <Path d="M-800 780C-200 700 250 650 500 690S900 700 1800 600" fill="none" stroke={colors.paper} strokeWidth={14} />
          <Path d="M425 330C445 450 430 560 470 688" fill="none" stroke={colors.line} strokeWidth={15} />
          <Path d="M425 330C445 450 430 560 470 688" fill="none" stroke={colors.paper} strokeWidth={10} />
          <Path d="M640 180 610 250 595 336" fill="none" stroke={colors.line} strokeWidth={13} />
          <Path d="M640 180 610 250 595 336" fill="none" stroke={colors.paper} strokeWidth={8} />
          <Path d="M-800 140C-200 200 150 300 425 330S800 340 1800 210" fill="none" stroke={colors.line} strokeWidth={32} />
          <Path d="M-800 140C-200 200 150 300 425 330S800 340 1800 210" fill="none" stroke={colors.paper} strokeWidth={25} />
          <Path d="M-800 140C-200 200 150 300 425 330S800 340 1800 210" fill="none" stroke={colors.panelLine} strokeWidth={2} strokeDasharray="14 12" />
          <Path d="M-800 900C-300 860 100 840 300 880 500 920 700 960 900 900 1100 840 1300 880 1800 860V2800H-800Z" fill={colors.panelLine} stroke={colors.line} strokeWidth={3} />
          <AnimatedPath d={ROUTE} fill="none" stroke={colors.accent} strokeWidth={9} strokeDasharray="2 20" strokeLinecap="round"
            opacity={Animated.multiply(draw, fade)} />
        </G>
      </Svg>
      <Animated.View
        pointerEvents="none"
        style={{
          position: 'absolute', left: 0, top: 0, width: truck, height: truck, marginLeft: -truck / 2, marginTop: -truck / 2,
          borderRadius: truck * 0.28, backgroundColor: colors.ink, borderWidth: 2, borderColor: colors.paper,
          alignItems: 'center', justifyContent: 'center',
          opacity: Animated.multiply(drive.interpolate({ inputRange: [0, 0.05], outputRange: [0, 1], extrapolate: 'clamp' }), fade),
          transform: [{ translateX: tx }, { translateY: ty }],
        }}
      >
        <Truck size={truck * 0.62} color={colors.paper} />
      </Animated.View>
    </>
  );
}

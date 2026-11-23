import { PropsWithChildren, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { colors } from '../theme';

// Motion kit — ports the wireframe canvas animations (Call Usta — Driver
// App.html) to plain RN Animated, so no extra native module is needed in
// Expo Go. Same curve as the wireframes' --ease: cubic-bezier(.22,1,.36,1).
export const ease = Easing.bezier(0.22, 1, 0.36, 1);

// OS "reduce motion" switch: entrances jump to their end state and loops
// never start. Module-level so every component reads the same value.
let reduceMotion = false;
AccessibilityInfo.isReduceMotionEnabled().then((v) => { reduceMotion = v; });
AccessibilityInfo.addEventListener('reduceMotionChanged', (v) => { reduceMotion = v; });
export const isReduceMotion = () => reduceMotion;

/** Starts `anim` on mount (unless reduce motion is on) and stops it on unmount. */
function useRun(make: () => Animated.CompositeAnimation, deps: unknown[] = []) {
  useEffect(() => {
    if (reduceMotion) return;
    const a = make();
    a.start();
    return () => a.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** Fade + slide into place on mount. `i` staggers siblings by 80 ms, like the wireframes' --i. */
export function Rise({ i = 0, x = 0, y = 16, delay = 0, style, children }: PropsWithChildren<{ i?: number; x?: number; y?: number; delay?: number; style?: StyleProp<ViewStyle> }>) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useRun(() => Animated.timing(v, { toValue: 1, duration: 600, delay: delay + i * 80, easing: ease, useNativeDriver: true }));
  const transform = [
    { translateX: v.interpolate({ inputRange: [0, 1], outputRange: [x, 0] }) },
    { translateY: v.interpolate({ inputRange: [0, 1], outputRange: [y, 0] }) },
  ];
  return <Animated.View style={[style, { opacity: v, transform }]}>{children}</Animated.View>;
}

/** Springs in from nothing (completion check, badges). */
export function PopIn({ delay = 0, style, children }: PropsWithChildren<{ delay?: number; style?: StyleProp<ViewStyle> }>) {
  const v = useRef(new Animated.Value(reduceMotion ? 1 : 0)).current;
  useRun(() => Animated.sequence([Animated.delay(delay), Animated.spring(v, { toValue: 1, friction: 5, tension: 120, useNativeDriver: true })]));
  return <Animated.View style={[style, { opacity: v.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: v }] }]}>{children}</Animated.View>;
}

/** Gives a quick springy bump every time `trigger` changes (selected chip, tapped star). */
export function Bump({ trigger, style, children }: PropsWithChildren<{ trigger: unknown; style?: StyleProp<ViewStyle> }>) {
  const v = useRef(new Animated.Value(1)).current;
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (reduceMotion) return;
    v.setValue(1.22);
    Animated.spring(v, { toValue: 1, friction: 4, tension: 160, useNativeDriver: true }).start();
  }, [trigger, v]);
  return <Animated.View style={[style, { transform: [{ scale: v }] }]}>{children}</Animated.View>;
}

/** Slow "breathing" scale loop (the SOS button). */
export function Breathe({ amount = 0.035, duration = 3000, style, children }: PropsWithChildren<{ amount?: number; duration?: number; style?: StyleProp<ViewStyle> }>) {
  const v = useRef(new Animated.Value(0)).current;
  useRun(() => Animated.loop(Animated.sequence([
    Animated.timing(v, { toValue: 1, duration: duration / 2, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
    Animated.timing(v, { toValue: 0, duration: duration / 2, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
  ])));
  return <Animated.View style={[style, { transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, 1 + amount] }) }] }]}>{children}</Animated.View>;
}

/** Concentric rings expanding out of a centre point. Position it absolutely behind the thing it ripples from. */
export function Ripple({ size, color = colors.accent, count = 3, duration = 2600, scaleTo = 1.6, loop = true, borderWidth = 3 }: { size: number; color?: string; count?: number; duration?: number; scaleTo?: number; loop?: boolean; borderWidth?: number }) {
  const rings = useRef(Array.from({ length: count }, () => new Animated.Value(0))).current;
  useRun(() => Animated.parallel(rings.map((r, k) => {
    const once = Animated.timing(r, { toValue: 1, duration, easing: Easing.out(Easing.ease), useNativeDriver: true });
    return Animated.sequence([Animated.delay((k * duration) / count), loop ? Animated.loop(once) : once]);
  })));
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      {rings.map((r, k) => (
        <Animated.View
          key={k}
          style={{
            position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth, borderColor: color,
            opacity: r.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }),
            transform: [{ scale: r.interpolate({ inputRange: [0, 1], outputRange: [1, scaleTo] }) }],
          }}
        />
      ))}
    </View>
  );
}

/** Rotating radar wedge — overlay it on a map or radar disc while searching. */
export function RadarSweep({ size, duration = 3200, color = colors.accent }: { size: number; duration?: number; color?: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useRun(() => Animated.loop(Animated.timing(v, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true })));
  const r = size / 2;
  // 100° wedge ending at 12 o'clock, plus a bright leading edge.
  const a = (100 * Math.PI) / 180;
  const sx = r - r * Math.sin(a), sy = r - r * Math.cos(a);
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.center]}>
      <Animated.View style={{ width: size, height: size, transform: [{ rotate: v.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }] }}>
        <Svg width={size} height={size}>
          <Path d={`M${r} ${r} L${sx} ${sy} A${r} ${r} 0 0 1 ${r} 0 Z`} fill={color} fillOpacity={0.16} />
          <Path d={`M${r} ${r} L${r} 0`} stroke={color} strokeOpacity={0.7} strokeWidth={2} />
        </Svg>
      </Animated.View>
    </View>
  );
}

/** Counts a number up from 0 on mount, rendering it through `format`. */
export function useCountUp(value: number, duration = 1200, delay = 300) {
  const [shown, setShown] = useState(reduceMotion ? value : 0);
  useEffect(() => {
    if (reduceMotion) { setShown(value); return; }
    const v = new Animated.Value(0);
    const id = v.addListener(({ value: n }) => setShown(n));
    // JS driver: the listener needs every frame's value.
    const a = Animated.timing(v, { toValue: value, duration, delay, easing: ease, useNativeDriver: false });
    a.start(() => setShown(value));
    return () => { a.stop(); v.removeListener(id); };
  }, [value, duration, delay]);
  return shown;
}

/** Scale-down-on-press for any pressable: spread the returned handlers + style. */
export function usePressScale(to = 0.96) {
  const v = useRef(new Animated.Value(1)).current;
  const go = (toValue: number) => Animated.spring(v, { toValue, friction: 6, tension: 220, useNativeDriver: true }).start();
  return { onPressIn: () => go(to), onPressOut: () => go(1), style: { transform: [{ scale: v }] } };
}

const styles = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center' } });

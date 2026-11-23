import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { colors, fonts } from '../../theme';
import { ease, isReduceMotion } from '../Motion';

// The Usta Çağır mark (same geometry as the back office BrandMark, viewBox
// 0 0 64 64) split into layers so the welcome intro can animate them apart:
// pin drops in with a bounce → green ring draws, then keeps a slow "signal"
// sweep → wrench tip pops → wordmark rises letter by letter (~1.6s).

const AnimatedPath = Animated.createAnimatedComponent(Path);
const RING = 'M19.4 36.4A16.6 16.6 0 1 1 44.6 36.4';
const RING_LEN = 76; // arc length of RING (r 16.6, ~261°)
const WORD = [...'Usta '].map((c) => ({ c, accent: false })).concat([...'Çağır'].map((c) => ({ c, accent: true })));

export function AnimatedMark({ size, playKey }: { size: number; playKey: number }) {
  const pin = useRef(new Animated.Value(0)).current;
  const ring = useRef(new Animated.Value(0)).current;
  const wrench = useRef(new Animated.Value(0)).current;
  const sweep = useRef(new Animated.Value(0)).current;
  const letters = useRef(WORD.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const all = [pin, ring, wrench, ...letters];
    if (isReduceMotion()) {
      all.forEach((v) => v.setValue(1));
      return;
    }
    all.forEach((v) => v.setValue(0));
    const intro = Animated.parallel([
      Animated.timing(pin, { toValue: 1, duration: 700, easing: ease, useNativeDriver: false }),
      Animated.timing(ring, { toValue: 1, duration: 600, delay: 300, easing: ease, useNativeDriver: false }),
      Animated.spring(wrench, { toValue: 1, delay: 800, friction: 5, tension: 140, useNativeDriver: false }),
      Animated.sequence([
        Animated.delay(900),
        Animated.stagger(40, letters.map((v) => Animated.timing(v, { toValue: 1, duration: 380, easing: ease, useNativeDriver: false }))),
      ]),
    ]);
    const sweepLoop = Animated.loop(Animated.timing(sweep, { toValue: 1, duration: 2600, useNativeDriver: false }));
    intro.start(({ finished }) => { if (finished) sweepLoop.start(); });
    return () => { intro.stop(); sweepLoop.stop(); };
  }, [playKey, pin, ring, wrench, sweep, letters]);

  const s = size / 64;
  const pinStyle = {
    opacity: pin.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
    transform: [{ translateY: pin.interpolate({ inputRange: [0, 0.62, 0.8, 1], outputRange: [-48 * s, 2 * s, -3 * s, 0] }) }],
  };
  const wrenchStyle = { opacity: wrench.interpolate({ inputRange: [0, 0.3], outputRange: [0, 1], extrapolate: 'clamp' }), transform: [{ scale: wrench }] };
  const box = { width: size, height: size };

  return (
    <View style={styles.wrap}>
      <View style={box}>
        <Animated.View style={[StyleSheet.absoluteFill, pinStyle]}>
          <Svg viewBox="0 0 64 64" width={size} height={size}>
            <Defs>
              <LinearGradient id="ucPin" x1="0" y1="0" x2="0.4" y2="1">
                <Stop offset="0" stopColor="#3a332a" /><Stop offset="0.55" stopColor="#1b1814" /><Stop offset="1" stopColor="#0d0b09" />
              </LinearGradient>
            </Defs>
            <Path d="M32 2.5C19.3 2.5 9 12.6 9 25.1c0 11.3 9.3 20.9 16.5 28.3L32 60.2l6.5-6.8C45.7 46 55 36.4 55 25.1 55 12.6 44.7 2.5 32 2.5z" fill="url(#ucPin)" />
            <Path d="M14 18.5A20 20 0 0 1 32 5.6" fill="none" stroke="#fff" strokeOpacity={0.16} strokeWidth={2.2} strokeLinecap="round" />
            <G fill={colors.paper}>
              <Path d="M23 15.4c0-2.2 1.7-4 3.9-4h10.2c2.2 0 3.9 1.8 3.9 4V31.6H23z" />
              <Rect x="20.2" y="17.6" width="2" height="5" rx="1" />
              <Rect x="41.8" y="17.6" width="2" height="5" rx="1" />
              <Rect x="28.9" y="31" width="6.2" height="12.4" rx="1.2" />
            </G>
            <Rect x="25" y="14" width="14" height="6.2" rx="1.4" fill="#1b1814" />
            <Rect x="27.6" y="23.2" width="8.8" height="1.6" rx="0.8" fill="#1b1814" />
            <Rect x="27.6" y="26.4" width="8.8" height="1.6" rx="0.8" fill="#1b1814" />
            <Rect x="24.6" y="22.8" width="2.2" height="1.8" rx="0.9" fill="#ea5a1a" />
            <Rect x="37.2" y="22.8" width="2.2" height="1.8" rx="0.9" fill="#ea5a1a" />
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, { opacity: pin.interpolate({ inputRange: [0, 0.5], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
          <Svg viewBox="0 0 64 64" width={size} height={size}>
            <Defs>
              <LinearGradient id="ucRing" x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor="#3fd18c" /><Stop offset="1" stopColor="#1f9d63" />
              </LinearGradient>
            </Defs>
            <AnimatedPath d={RING} fill="none" stroke="url(#ucRing)" strokeWidth={2.8} strokeLinecap="round"
              strokeDasharray={`${RING_LEN} ${RING_LEN}`} strokeDashoffset={ring.interpolate({ inputRange: [0, 1], outputRange: [RING_LEN, 0] })} />
            <AnimatedPath d={RING} fill="none" stroke="#b9ffd9" strokeWidth={2.8} strokeLinecap="round"
              strokeDasharray={`${RING_LEN * 0.1} ${RING_LEN * 0.9}`}
              strokeDashoffset={sweep.interpolate({ inputRange: [0, 1], outputRange: [RING_LEN * 0.1, -RING_LEN] })}
              opacity={ring.interpolate({ inputRange: [0.9, 1], outputRange: [0, 1], extrapolate: 'clamp' })} />
          </Svg>
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFill, wrenchStyle]}>
          <Svg viewBox="0 0 64 64" width={size} height={size}>
            <Defs>
              <LinearGradient id="ucWrench" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#ff8a3d" /><Stop offset="1" stopColor="#d6531c" />
              </LinearGradient>
            </Defs>
            <Path d="M27.9 35.8A11 11 0 0 0 22.5 51.5L32 62.6 41.5 51.5A11 11 0 0 0 36.1 35.8V41.8L32 45 27.9 41.8z"
              fill="url(#ucWrench)" stroke={colors.paper} strokeWidth={1.4} strokeLinejoin="round" />
            <Path d="M24.6 46.5a8 8 0 0 1 2.4-6.2" fill="none" stroke="#fff" strokeOpacity={0.45} strokeWidth={1.3} strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </View>
      <View style={styles.word} accessibilityRole="header" accessibilityLabel="Usta Çağır">
        {WORD.map((l, i) => (
          <Animated.Text
            key={i}
            style={[styles.letter, { fontSize: size * 0.42, color: l.accent ? colors.accent : colors.ink },
              { opacity: letters[i], transform: [{ translateY: letters[i].interpolate({ inputRange: [0, 1], outputRange: [14, 0] }) }] }]}
          >
            {l.c}
          </Animated.Text>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 6 },
  word: { flexDirection: 'row' },
  letter: { fontFamily: fonts.display, letterSpacing: -0.5 },
});

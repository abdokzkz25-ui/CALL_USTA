import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { isReduceMotion } from './Motion';

// Usta Bot bust — port of Head.dc.html (crop="bust") from the
// "Usta Çağır AI Agents" canvas. The face shows the mood, the chest screen
// shows what the assistant is doing. Orange glow = driver, green = usta.
export type BotRole = 'driver' | 'usta';
export type BotExpr = 'neutral' | 'listening' | 'thinking' | 'happy' | 'searching' | 'surprised' | 'celebrating';

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
const star = 'M10 1.5l2.5 5.3 5.8.7-4.3 4 1.2 5.7-5.2-3-5.2 3 1.2-5.7-4.3-4 5.8-.7z';
const FACE: Record<BotExpr, { eye: string; fill: string; stroke: string; mouth: string; mfill: string }> = {
  neutral: { eye: circle(10, 10, 6), fill: '#ffe2cf', stroke: 'none', mouth: 'M7 4q4 3 8 0', mfill: 'none' },
  listening: { eye: circle(7, 9, 6.5), fill: '#ffe2cf', stroke: 'none', mouth: 'M8 5h6', mfill: 'none' },
  thinking: { eye: 'M4 12a6 6 0 0 1 12 0z', fill: '#ffe2cf', stroke: '#ffe2cf', mouth: 'M6 5h10', mfill: 'none' },
  happy: { eye: 'M3 13q7-10 14 0', fill: 'none', stroke: '#ffe2cf', mouth: 'M4 2q7 8 14 0', mfill: 'none' },
  searching: { eye: circle(13, 10, 5), fill: '#ffe2cf', stroke: 'none', mouth: 'M8 5q3-2 6 0', mfill: 'none' },
  surprised: { eye: circle(10, 10, 8), fill: '#ffe2cf', stroke: 'none', mouth: 'M11 1a3.5 3.5 0 1 0 0.01 0', mfill: '#f08a55' },
  celebrating: { eye: star, fill: '#ffe2cf', stroke: 'none', mouth: 'M3 2q8 9 16 0z', mfill: '#f08a55' },
};
const GLYPH: Record<BotExpr, string> = {
  neutral: 'M14 16.5a2.5 2.5 0 1 0 5 0a2.5 2.5 0 1 0 -5 0',
  listening: 'M12.5 15v3M14.5 13v7M16.5 11.5v10M18.5 13v7M20.5 15v3',
  thinking: 'M12.6 16.5h.1M16.5 16.5h.1M20.4 16.5h.1',
  happy: 'M12.6 16.8l2.7 2.7 5.2-5.4',
  searching: 'M13 15.5a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0 -5.6 0M17.8 17.6l2.4 2.4',
  surprised: 'M16.5 12.2v4.8M16.5 20.3v.1',
  celebrating: 'M16.5 11.5l1.3 3 3 1.2-3 1.2-1.3 3-1.3-3-3-1.2 3-1.2z',
};
// Head motion per expression: [duration ms, translateY keyframes, rotate keyframes (deg)], same curves as the canvas.
const MOTION: Record<BotExpr, [number, number[], number[]]> = {
  neutral: [4000, [0, -5, 0], [-2, 2, -2]],
  listening: [1100, [0, 4, 0], [9, 6, 9]],
  thinking: [2400, [0, -3, 0], [-6, -2, -6]],
  happy: [1600, [0, -14, 0, 0, 0], [0, 0, 0, 0, 0]],
  celebrating: [1600, [0, -14, 0, 0, 0], [0, 0, 0, 0, 0]],
  searching: [4000, [0, -5, 0], [-2, 2, -2]],
  surprised: [2400, [0, -8, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]],
};

export function UstaBust({ role, expr = 'neutral', size = 120 }: { role: BotRole; expr?: BotExpr; size?: number }) {
  const t = useRef(new Animated.Value(0)).current;
  const fast = useRef(new Animated.Value(0)).current;
  const [blink, setBlink] = useState(false);
  const [dur, ys, rs] = MOTION[expr];

  useEffect(() => {
    if (isReduceMotion()) return;
    t.setValue(0);
    const a = Animated.loop(Animated.timing(t, { toValue: 1, duration: dur, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, [expr]);

  useEffect(() => {
    if (isReduceMotion()) return;
    const a = Animated.loop(Animated.timing(fast, { toValue: 1, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    a.start();
    return () => a.stop();
  }, []);

  useEffect(() => {
    const id = setInterval(() => { setBlink(true); setTimeout(() => setBlink(false), 150); }, 5000);
    return () => clearInterval(id);
  }, []);

  const steps = (n: number) => Array.from({ length: n }, (_, i) => i / (n - 1));
  const k = size / 240;
  const translateY = t.interpolate({ inputRange: steps(ys.length), outputRange: ys.map((v) => v * k) });
  const rotate = t.interpolate({ inputRange: steps(rs.length), outputRange: rs.map((v) => `${v}deg`) });
  const lean = expr === 'listening' ? -6 * k : 0;
  const driver = role === 'driver';
  const status = driver ? '#f08a55' : '#5fd39a';
  const f = FACE[expr];
  const eye = blink && !['happy', 'thinking'].includes(expr) ? 'M4 10h12' : f.eye;
  const eyeStroke = eye === 'M4 10h12' ? '#ffe2cf' : f.stroke;
  const eyeShift = expr === 'searching'
    ? fast.interpolate({ inputRange: [0, 0.3, 0.7, 1], outputRange: [0, 5 * k, -7 * k, 0] })
    : 0;
  const dot = (d: number) => fast.interpolate({ inputRange: [0, 0.2 + d, 0.4 + d, 1], outputRange: [0, -6 * k, 0, 0] });
  const screenFill = expr === 'neutral' || expr === 'celebrating' ? status : 'none';

  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ translateX: lean }, { translateY }, { rotate }] }}>
        <Svg width={size} height={size} viewBox="0 0 240 240">
          <Defs>
            <RadialGradient id="or" cx="30%" cy="20%" r="90%">
              <Stop offset="0" stopColor="#ffd2b5" />
              <Stop offset="0.18" stopColor="#f29763" />
              <Stop offset="0.46" stopColor="#e2662c" />
              <Stop offset="0.74" stopColor="#c24a17" />
              <Stop offset="1" stopColor="#8f340f" />
            </RadialGradient>
            <LinearGradient id="cr" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#ffffff" />
              <Stop offset="0.4" stopColor="#e9e4d8" />
              <Stop offset="1" stopColor="#b8b0a0" />
            </LinearGradient>
            <LinearGradient id="dk" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor="#34302a" />
              <Stop offset="1" stopColor="#0e0c0a" />
            </LinearGradient>
            <RadialGradient id="ch" cx="34%" cy="24%" r="85%">
              <Stop offset="0" stopColor="#4a443b" />
              <Stop offset="0.45" stopColor="#2c2822" />
              <Stop offset="1" stopColor="#16130f" />
            </RadialGradient>
            <LinearGradient id="ucap" x1="0" y1="0" x2="0.3" y2="1">
              <Stop offset="0" stopColor="#ffffff" />
              <Stop offset="0.7" stopColor="#e9e4d8" />
              <Stop offset="1" stopColor="#c9c2b3" />
            </LinearGradient>
          </Defs>

          {/* torso + chest screen */}
          <Path d="M58 240V216a40 40 0 0 1 40-40h44a40 40 0 0 1 40 40V240z" fill="url(#or)" />
          <Rect x="88" y="190" width="64" height="42" rx="12" fill="url(#dk)" stroke={expr === 'listening' ? 'rgba(240,138,85,0.55)' : 'none'} strokeWidth="2" />
          <G transform="translate(104 195)">
            <Path d="M25 16.5a8.5 8.5 0 01-12.6 7.5L7 25.5l1.6-5.2A8.5 8.5 0 1125 16.5z" fill="none" stroke={status} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <Path d={GLYPH[expr]} fill={screenFill} stroke={status} strokeWidth={expr === 'thinking' ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" />
          </G>
          <Circle cx="59" cy="201" r="15" fill="url(#cr)" />
          <Circle cx="181" cy="201" r="15" fill="url(#cr)" />
          <Rect x="94" y="168" width="52" height="14" rx="7" fill="url(#cr)" />

          {/* ears (right ear glows while listening) + head */}
          <Rect x="36" y="86" width="16" height="30" rx="8" fill="url(#cr)" />
          <Rect x="188" y="86" width="16" height="30" rx="8" fill={expr === 'listening' ? '#f08a55' : 'url(#cr)'} />
          <Path d="M45 120a70 70 0 0 1 150 0v8a46 46 0 0 1-46 46H91a46 46 0 0 1-46-46z" fill="url(#or)" />
          <Rect x="59" y="96" width="122" height="52" rx="26" fill="url(#dk)" />
        </Svg>
        {/* eyes + mouth on their own layer so they can scan (searching) */}
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, transform: [{ translateX: eyeShift }] }}>
          <Svg width={size} height={size} viewBox="0 0 240 240">
            <G transform="translate(84 109) scale(1.3)">
              <Path d={eye} fill={eye === 'M4 10h12' ? 'none' : f.fill} stroke={eyeStroke} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </G>
            <G transform="translate(130 109) scale(1.3)">
              <Path d={eye} fill={eye === 'M4 10h12' ? 'none' : f.fill} stroke={eyeStroke} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </G>
            <G transform="translate(109 134)">
              <Path d={f.mouth} fill={f.mfill} stroke="#f08a55" strokeWidth="1.8" strokeLinecap="round" />
            </G>
          </Svg>
        </Animated.View>
        {/* cap on top */}
        <Svg width={size} height={size} viewBox="0 0 240 240" style={{ position: 'absolute' }}>
          {driver ? (
            <G>
              <Path d="M48 92H192Q192 110 120 110Q48 110 48 92Z" fill="url(#ch)" />
              <Path d="M44 104V96Q44 34 120 34Q196 34 196 96V104Z" fill="url(#ch)" />
              <Rect x="114" y="31" width="12" height="8" rx="4" fill="#2c2822" />
              <Circle cx="120" cy="71" r="15" fill="#faf8f3" />
              <G transform="translate(111 62) scale(0.75)">
                <Path d="M12 22s7.5-7.9 7.5-12.5a7.5 7.5 0 10-15 0C4.5 14.1 12 22 12 22z" fill="#d6531c" />
                <Circle cx="12" cy="9.5" r="2.8" fill="#faf8f3" />
              </G>
            </G>
          ) : (
            <G>
              <Path d="M48 94H192Q192 112 120 112Q48 112 48 94Z" fill="url(#ucap)" />
              <Path d="M44 104V94Q44 32 120 32Q196 32 196 94V104Z" fill="url(#or)" />
              <Path d="M74 104V84Q74 44 120 44Q166 44 166 84V104Z" fill="url(#ucap)" />
              <Circle cx="120" cy="71" r="15" fill="#d6531c" />
              <G transform="translate(111 62) scale(0.75)">
                <Path d="M14.7 6.3a4 4 0 10-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.8 2.8-2-2z" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
              </G>
            </G>
          )}
        </Svg>
        {/* listening: sound waves flow in from the right */}
        {expr === 'listening' && [0, 0.25, 0.5].map((d, i) => (
          <Animated.View key={i} style={{ position: 'absolute', left: (198 + i * 10) * k, top: (72 + (2 - i) * 7) * k, opacity: fast.interpolate({ inputRange: [0, d + 0.01, d + 0.3, Math.min(d + 0.6, 1)], outputRange: [0, 0, 1, 0], extrapolate: 'clamp' }) }}>
            <Svg width={14 * k} height={(16 + i * 14) * k} viewBox={`0 0 14 ${16 + i * 14}`}>
              <Path d={`M2 2q${6 + i * 3} ${7 + i * 7} 0 ${12 + i * 14}`} fill="none" stroke="#d6531c" strokeWidth="3" strokeLinecap="round" />
            </Svg>
          </Animated.View>
        ))}
        {/* thinking: dots bounce over the cap */}
        {expr === 'thinking' && [0, 0.15, 0.3].map((d, i) => (
          <Animated.View key={i} style={{ position: 'absolute', left: (98 + i * 16) * k, top: 6 * k, width: 10 * k, height: 10 * k, borderRadius: 5 * k, backgroundColor: '#201d18', transform: [{ translateY: dot(d) }] }} />
        ))}
      </Animated.View>
    </View>
  );
}

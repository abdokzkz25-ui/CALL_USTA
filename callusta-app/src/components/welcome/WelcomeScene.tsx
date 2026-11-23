import { ReactNode, useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import Svg, { Circle, Ellipse, G, Path, Rect, Text as SvgText } from 'react-native-svg';
import { colors, fonts } from '../../theme';
import { isReduceMotion } from '../Motion';
import type { WelcomeScene } from '../../lib/welcomeChoice';
import { ROUTE, TB2, TWA, TWB, VAN } from './scenePaths';

// Reactive welcome map scenes (Sol mockup `.scenes`), drawn over WelcomeMap in
// the same 390×384 space. Each scene has ONE looping clock (seconds, 0→cycle);
// every blink, ring, door and vehicle is an interpolation of that clock, so
// switching scenes only starts/stops one animation.
//
// Opacity is animated on leaf shapes only, never on a <G>: an animated group
// opacity crashes react-native-svg on Android ("Underflow in restore").

const AT = Animated.createAnimatedComponent(SvgText);
const AC = Animated.createAnimatedComponent(Circle);
const AR = Animated.createAnimatedComponent(Rect);
const AP = Animated.createAnimatedComponent(Path);
const AE = Animated.createAnimatedComponent(Ellipse);

type Clock = Animated.Value;
type Fade = Animated.AnimatedInterpolation<number>;
/** A shape's own opacity, times an optional fade. */
const mul = (fade: Fade | undefined, base = 1) => (fade === undefined ? base : base === 1 ? fade : Animated.multiply(fade, base));
type Key = [phase: number, value: number | string];
const inOut = Easing.bezier(0.65, 0, 0.35, 1);

/** Repeats `keys` (phase 0..1 → value) every `period` s from `delay`, across the clock's cycle. */
function wave(t: Clock, cycle: number, period: number, keys: Key[], delay = 0) {
  const inR: number[] = [0];
  const outR: (number | string)[] = [keys[0][1]];
  for (let s = delay; s < cycle; s += period) {
    for (const [ph, v] of keys) {
      const x = Math.min(cycle, s + ph * period);
      if (x >= inR[inR.length - 1]) { inR.push(x); outR.push(v); }
    }
  }
  if (inR[inR.length - 1] < cycle) { inR.push(cycle); outR.push(outR[outR.length - 1]); }
  return t.interpolate({ inputRange: inR, outputRange: outR as number[] });
}

/** 1 inside [a, b) of the cycle, else 0 (mockup data-vis). */
const windowed = (t: Clock, cycle: number, a: number, b: number) =>
  wave(t, cycle, cycle, [[0, a > 0 ? 0 : 1], [a / cycle, 0], [a / cycle, 1], [b / cycle, 1], [b / cycle, 0], [1, 0]]);

const blink = (t: Clock, cycle: number, period: number) => wave(t, cycle, period, [[0, 1], [0.5, 1], [0.5, 0.15], [1, 0.15]]);

// ---------- art ----------

function Hazards({ t, cycle, fade }: { t: Clock; cycle: number; fade?: Fade }) {
  const b = fade ? Animated.multiply(blink(t, cycle, 1), fade) : blink(t, cycle, 1);
  const halo = Animated.multiply(b, 0.28);
  return (
    <>
      <AC cx={-41} cy={-9} r={6} fill={colors.accent} opacity={halo} /><AC cx={-41} cy={-9} r={2.4} fill={colors.accent} opacity={b} />
      <AC cx={29.5} cy={-10} r={6} fill={colors.accent} opacity={halo} /><AC cx={29.5} cy={-10} r={2.4} fill={colors.accent} opacity={b} />
    </>
  );
}

function Smoke({ t, cycle }: { t: Clock; cycle: number }) {
  return (
    <G fill={colors.line}>
      {[[18, 3.5, 0], [21, 3, 0.8], [16, 3.2, 1.6]].map(([cx, r, d]) => (
        <AC key={d} cx={cx}
          cy={wave(t, cycle, 2.4, [[0, -28], [1, -44]], d)}
          r={wave(t, cycle, 2.4, [[0, r * 0.6], [1, r * 1.5]], d)}
          opacity={wave(t, cycle, 2.4, [[0, 0.8], [1, 0]], d)} />
      ))}
    </G>
  );
}

/** The broken-down truck (origin = rear axle line). */
function BrokenTruck({ t, cycle, smoke = true, fade }: { t: Clock; cycle: number; smoke?: boolean; fade?: Fade }) {
  const o = mul(fade);
  return (
    <>
      <AE cx={-5} cy={1.5} rx={36} ry={3} fill={colors.ink} opacity={mul(fade, 0.18)} />
      <AR x={-40} y={-25} width={47} height={20} rx={2.5} fill={colors.paper} stroke={colors.ink} strokeWidth={1.8} opacity={o} />
      <AR x={-40} y={-10} width={47} height={3} fill={colors.accent} opacity={o} />
      <AR x={-41} y={-5.5} width={71} height={3} rx={1} fill={colors.ink} opacity={o} />
      <AP d="M9-5V-21a2 2 0 0 1 2-2h11l7 9v9z" fill={colors.ink} opacity={o} />
      <AP d="M19.5-20.5h2.5l5 6.5h-7.5z" fill={colors.line} opacity={o} />
      {[-34, -26.5, 12, 24].map((cx) => <AC key={cx} cx={cx} cy={-1} r={3.6} fill={colors.ink} stroke={colors.paper} strokeWidth={1.2} opacity={o} />)}
      <Hazards t={t} cycle={cycle} fade={fade} />
      {smoke && <Smoke t={t} cycle={cycle} />}
    </>
  );
}

function Van({ t, cycle }: { t: Clock; cycle: number }) {
  return (
    <>
      <Ellipse cy={1.2} rx={13} ry={2.2} fill={colors.ink} opacity={0.2} />
      <Path d="M-12 0V-11a1.5 1.5 0 0 1 1.5-1.5H5l7 6.5V0z" fill={colors.paper} stroke={colors.ink} strokeWidth={1.5} strokeLinejoin="round" />
      <Path d="M5.5-11.5l5.2 5H5.5z" fill={colors.line} /><Rect x={-12} y={-6} width={24} height={2.4} fill={colors.accent} />
      <AR x={-5} y={-15.5} width={6} height={3} rx={1} fill={colors.accent} opacity={blink(t, cycle, 0.7)} />
      <G fill={colors.ink} stroke={colors.paper} strokeWidth={1}><Circle cx={-7} r={2.7} /><Circle cx={6.5} r={2.7} /></G>
    </>
  );
}

function TowRig({ t, cycle }: { t: Clock; cycle: number }) {
  return (
    <>
      <Ellipse cy={1.2} rx={15} ry={2.2} fill={colors.ink} opacity={0.2} />
      <Rect x={-15} y={-7} width={19} height={5} rx={1} fill={colors.accent} />
      <Path d="M-13-7l-5-8M-18-15v4" stroke={colors.ink} strokeWidth={2} strokeLinecap="round" fill="none" />
      <Path d="M4-2V-12a1.5 1.5 0 0 1 1.5-1.5H10l5 6V-2z" fill={colors.ink} /><Path d="M10-12.5l3.6 4.5H10z" fill={colors.line} />
      <AR x={5.5} y={-16} width={4} height={2.6} rx={1} fill={colors.accent} opacity={blink(t, cycle, 0.7)} />
      <Rect x={-16} y={-3} width={32} height={2.4} rx={1} fill={colors.ink} />
      <G fill={colors.ink} stroke={colors.paper} strokeWidth={1}><Circle cx={-9} r={2.8} /><Circle cx={9} r={2.8} /></G>
    </>
  );
}

const WRENCH = 'M14.7 6.3a4 4 0 10-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.8 2.8-2-2z';

/** Roller door that lifts (mockup `door`, 6.5s): height 32 → 18%. */
function Shutter({ t, cycle, x, y, w, h }: { t: Clock; cycle: number; x: number; y: number; w: number; h: number }) {
  return (
    <AR x={x} y={y} width={w} fill={colors.panelLine} stroke={colors.line}
      height={wave(t, cycle, 6.5, [[0, h], [0.1, h * 0.18], [0.85, h * 0.18], [0.95, h], [1, h]])} />
  );
}

function Workshop({ t, cycle }: { t: Clock; cycle: number }) {
  return (
    <G transform="translate(30 212)">
      <Rect x={-6} y={52} width={100} height={9} rx={3} fill={colors.panelLine} />
      <Rect x={0} y={14} width={88} height={42} fill={colors.paper} stroke={colors.ink} strokeWidth={1.8} />
      <Path d="M-4 16L10 4H78L92 16Z" fill={colors.ink} />
      <Rect x={12} y={-9} width={64} height={14} rx={3} fill={colors.accent} />
      <SvgText x={44} y={1} textAnchor="middle" fontFamily={fonts.display} fontSize={6.8} letterSpacing={0.2} fill="#fff">USTA ATÖLYESİ</SvgText>
      <Rect x={8} y={24} width={18} height={12} rx={1} fill={colors.line} stroke={colors.ink} strokeWidth={1.4} />
      <Rect x={34} y={24} width={36} height={32} fill={colors.ink} />
      <G transform="translate(45 34) scale(0.58)"><Path d={WRENCH} fill="none" stroke={colors.muted} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" /></G>
      <Shutter t={t} cycle={cycle} x={34} y={24} w={36} h={32} />
    </G>
  );
}

function TowDepot({ t, cycle }: { t: Clock; cycle: number }) {
  return (
    <G transform="translate(262 116)">
      <Rect x={-2} y={31} width={78} height={5} rx={2} fill={colors.panelLine} />
      <Rect x={0} y={2} width={72} height={30} fill={colors.paper} stroke={colors.ink} strokeWidth={1.6} />
      <Rect x={-2} y={-1} width={76} height={5} fill={colors.ink} />
      <Rect x={3} y={12} width={20} height={20} fill={colors.ink} />
      <Shutter t={t} cycle={cycle} x={3} y={12} w={20} h={20} />
      <Rect x={28} y={9} width={40} height={12} rx={3} fill={colors.accent} />
      <SvgText x={48} y={18} textAnchor="middle" fontFamily={fonts.display} fontSize={7.6} letterSpacing={0.5} fill="#fff">ÇEKİCİ</SvgText>
      <Rect x={30} y={24} width={10} height={6} rx={1} fill={colors.line} /><Rect x={44} y={24} width={10} height={6} rx={1} fill={colors.line} />
      <Rect x={58} y={24} width={8} height={6} rx={1} fill={colors.line} />
    </G>
  );
}

/** "+₺…" earnings bubble, shown while `on` is 1. */
function Popper({ x, y, label, on }: { x: number; y: number; label: string; on: Animated.AnimatedInterpolation<number> }) {
  return (
    <G transform={`translate(${x} ${y})`}>
      <AR x={-44} y={-13} width={88} height={26} rx={13} fill={colors.ink} opacity={on} />
      <AP d="M-5 13L0 19 5 13Z" fill={colors.ink} opacity={on} />
      <AC cx={-31} r={8} fill={colors.signal} opacity={on} />
      <AP d="M-35 0l3 3 5-6" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={on} />
      <AT x={6} y={4.5} textAnchor="middle" fontFamily={fonts.display} fontSize={12} fill={colors.paper} opacity={on}>{label}</AT>
    </G>
  );
}

const dashed = (d: string) => <Path d={d} fill="none" stroke={colors.ink} strokeOpacity={0.3} strokeWidth={2} strokeDasharray="2 5" strokeLinecap="round" />;

// ---------- movers (vehicles along a sampled path) ----------

type Track = { len: number; pts: readonly (readonly [number, number, number, number])[] };
type Move = { track: Track; lead: number; dur: number; cycle: number; fin?: number; vis?: [number, number] };

/** Progress 0..1 along the track (in-out eased), as the mockup's `mk()`. */
const progress = (t: Clock, m: Move) =>
  t.interpolate({ inputRange: [0, m.lead, m.lead + m.dur, m.cycle], outputRange: [0, 0, 1, 1], easing: inOut });

/** Fade in after `fin`, fade out in the last 0.35s, hidden outside `vis`. */
function moverOpacity(t: Clock, m: Move) {
  const fin = m.fin ?? 0;
  const [a, b] = m.vis ?? [0, m.cycle];
  const keys: [number, number][] = [[0, 0], [Math.max(a, fin), 0], [Math.max(a, fin) + 0.3, 1], [Math.min(b, m.cycle - 0.35), 1], [Math.min(b, m.cycle), 0], [m.cycle, 0]];
  const inR: number[] = [];
  const outR: number[] = [];
  keys.forEach(([x, v]) => { const xx = Math.max(x, inR.length ? inR[inR.length - 1] : 0); inR.push(xx); outR.push(v); });
  return t.interpolate({ inputRange: inR, outputRange: outR });
}

/** 1 once the mover has arrived, until the cycle's fade-out (mockup data-pop). */
const arrived = (t: Clock, m: Move) =>
  t.interpolate({ inputRange: [0, m.lead + m.dur - 0.001, m.lead + m.dur, m.cycle - 0.36, m.cycle - 0.35, m.cycle], outputRange: [0, 0, 1, 1, 0, 0] });

/** A vehicle drawn around (0,0) in a box of ±hw/±hh scene units, riding its track. */
function Mover({ t, m, k, hw, hh, children }: { t: Clock; m: Move; k: number; hw: number; hh: number; children: ReactNode }) {
  const f = progress(t, m);
  const stops = m.track.pts.map((_, i) => i / (m.track.pts.length - 1));
  const pick = (j: number) => m.track.pts.map((p) => p[j]);
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        position: 'absolute', left: -hw * k, top: -hh * k, width: 2 * hw * k, height: 2 * hh * k,
        opacity: moverOpacity(t, m),
        transform: [
          { translateX: f.interpolate({ inputRange: stops, outputRange: pick(0).map((x) => x * k) }) },
          { translateY: f.interpolate({ inputRange: stops, outputRange: pick(1).map((y) => y * k) }) },
          { rotate: f.interpolate({ inputRange: stops, outputRange: pick(2).map((a) => `${a}deg`) }) },
          { scaleX: f.interpolate({ inputRange: stops, outputRange: pick(3) }) },
        ],
      }}
    >
      <Svg width="100%" height="100%" viewBox={`${-hw} ${-hh} ${2 * hw} ${2 * hh}`}>{children}</Svg>
    </Animated.View>
  );
}

// ---------- scenes ----------

const CYCLE = { driver: 6, repair: 6.5, tow: 7.5, both: 6.5 } as const;
// Reduced-motion key frame per scene (mockup data-still-t).
const STILL = { driver: 3.4, repair: 4.6, tow: 2.6, both: 4.6 } as const;
type Live = keyof typeof CYCLE;

const VAN_MOVE: Move = { track: VAN, lead: 0.8, dur: 3.6, cycle: 6.5, fin: 0.5 };

function DriverScene({ t }: { t: Clock }) {
  const c = CYCLE.driver;
  const pins: [number, number, number][] = [[200, 126, 0.2], [366, 120, 0.6], [362, 238, 1.4], [250, 232, 1.0]];
  const eta = wave(t, c, c, [[0, 0], [0.46, 0], [0.52, 1], [0.86, 1], [0.96, 0], [1, 0]]);
  return (
    <>
      <G transform="translate(300 152)">
        {[0, 1.2].map((d) => (
          <AC key={d} r={wave(t, c, 2.4, [[0, 8.4], [1, 70]], d)} opacity={wave(t, c, 2.4, [[0, 0.7], [1, 0]], d)}
            fill="none" stroke={colors.accent} strokeWidth={2} />
        ))}
      </G>
      <AP d={ROUTE_D} fill="none" stroke={colors.paper} strokeWidth={8} strokeLinecap="round" strokeDasharray={`${ROUTE.len} ${ROUTE.len}`}
        strokeDashoffset={wave(t, c, c, [[0, ROUTE.len], [0.3, ROUTE.len], [0.5, 0], [1, 0]])}
        opacity={wave(t, c, c, [[0, 1], [0.86, 1], [0.96, 0], [1, 0]])} />
      <AP d={ROUTE_D} fill="none" stroke={colors.accent} strokeWidth={3.5} strokeLinecap="round" strokeDasharray={`${ROUTE.len} ${ROUTE.len}`}
        strokeDashoffset={wave(t, c, c, [[0, ROUTE.len], [0.3, ROUTE.len], [0.5, 0], [1, 0]])}
        opacity={wave(t, c, c, [[0, 1], [0.86, 1], [0.96, 0], [1, 0]])} />
      {pins.map(([x, y, d]) => {
        const lit: Key[] = [[0, colors.paper], [0.08, colors.paper], [0.14, colors.accent], [0.88, colors.accent], [0.96, colors.paper], [1, colors.paper]];
        const edge: Key[] = [[0, colors.ink], [0.08, colors.ink], [0.14, colors.paper], [0.88, colors.paper], [0.96, colors.ink], [1, colors.ink]];
        const icon: Key[] = [[0, colors.ink], [0.08, colors.ink], [0.14, '#ffffff'], [0.88, '#ffffff'], [0.96, colors.ink], [1, colors.ink]];
        return (
          <G key={`${x}-${y}`} transform={`translate(${x} ${y})`}>
            <AC r={wave(t, c, 6, [[0, 10], [0.08, 10], [0.26, 26], [1, 26]], d)} opacity={wave(t, c, 6, [[0, 0.8], [0.08, 0.8], [0.26, 0], [1, 0]], d)}
              fill="none" stroke={colors.accent} strokeWidth={2} />
            <AC r={10} fill={wave(t, c, 6, lit, d)} stroke={wave(t, c, 6, edge, d)} strokeWidth={1.8} />
            <G transform="translate(-5.5 -5.5) scale(0.46)">
              <AP d={WRENCH} fill="none" stroke={wave(t, c, 6, icon, d)} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
            </G>
          </G>
        );
      })}
      <G transform="translate(250 232)">
        <AR x={13} y={-10} width={36} height={20} rx={6} fill={colors.ink} opacity={eta} />
        <AT x={31} y={4} textAnchor="middle" fontFamily={fonts.display} fontSize={10.5} fill={colors.paper} opacity={eta}>4 dk</AT>
      </G>
      <G transform="translate(248 168)"><Path d="M0-10L8 4H-8Z" fill={colors.paper} stroke={colors.accent} strokeWidth={2} strokeLinejoin="round" /></G>
      <G transform="translate(300 167) rotate(-4)"><BrokenTruck t={t} cycle={c} smoke={false} /></G>
    </>
  );
}
const ROUTE_D = 'M250 222C252 200 268 186 290 172';

function RepairScene({ t }: { t: Clock }) {
  const c = CYCLE.repair;
  return (
    <>
      {dashed('M81 262L84 282C120 278 160 286 184 292C170 246 175 206 168 162C182 164 190 165 196 165')}
      <Workshop t={t} cycle={c} />
      <G transform="translate(250 167) rotate(-3)"><BrokenTruck t={t} cycle={c} /></G>
      <Popper x={258} y={128} label="+₺1.800" on={arrived(t, VAN_MOVE)} />
    </>
  );
}

const TWA_MOVE: Move = { track: TWA, lead: 0.5, dur: 1.8, cycle: 7.5, vis: [0, 3] };
const TWB_MOVE: Move = { track: TWB, lead: 3, dur: 3, cycle: 7.5, vis: [3, 7.5] };

function TowScene({ t }: { t: Clock }) {
  const c = CYCLE.tow;
  const hooked = windowed(t, c, 2.3, 3.1);
  return (
    <>
      {dashed('M270 146C258 148 244 150 238 156C234 162 238 165 246 165 C290 166 330 163 372 158')}
      <TowDepot t={t} cycle={c} />
      <G transform="translate(198 167)"><BrokenTruck t={t} cycle={c} fade={windowed(t, c, 0, 3)} /></G>
      <G transform="translate(228 152)">
        <AC r={9} fill={colors.signal} stroke={colors.paper} strokeWidth={2} opacity={hooked} />
        <AP d="M-4 0l3 3 5-6" stroke="#fff" strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" opacity={hooked} />
      </G>
      <Popper x={332} y={122} label="+₺2.400" on={arrived(t, TWB_MOVE)} />
    </>
  );
}

const TB2_MOVE: Move = { track: TB2, lead: 1.2, dur: 3.4, cycle: 6.5 };

function BothScene({ t }: { t: Clock }) {
  const c = CYCLE.both;
  return (
    <>
      {dashed('M81 262L84 282C120 278 160 286 184 292C170 246 175 206 168 162C182 164 190 165 196 165')}
      {dashed('M44 270L46 284C96 280 150 284 195 292C232 298 262 302 292 302')}
      <Workshop t={t} cycle={c} />
      <G transform="translate(250 167) rotate(-3)"><BrokenTruck t={t} cycle={c} /></G>
      <G transform="translate(316 300)">
        <AC cy={-16} r={wave(t, c, 6, [[0, 9], [0.08, 9], [0.26, 23], [1, 23]], 0.4)} opacity={wave(t, c, 6, [[0, 0.8], [0.08, 0.8], [0.26, 0], [1, 0]], 0.4)}
          fill="none" stroke={colors.accent} strokeWidth={2} />
        <Path d="M0 0C-7-8-9-12-9-16a9 9 0 0 1 18 0c0 4-2 8-9 16z" fill={colors.accent} stroke={colors.paper} strokeWidth={2} />
        <SvgText x={0} y={-12} textAnchor="middle" fontFamily={fonts.display} fontSize={12} fill="#fff">!</SvgText>
      </G>
      <Popper x={258} y={128} label="+₺1.800" on={arrived(t, VAN_MOVE)} />
      <Popper x={316} y={262} label="+₺2.400" on={arrived(t, TB2_MOVE)} />
    </>
  );
}

/** Vehicles live in RN Views over the Svg (transforms along a path aren't animatable in-SVG). */
function Movers({ scene, t, k }: { scene: Live; t: Clock; k: number }) {
  if (scene === 'repair') return <Mover t={t} m={VAN_MOVE} k={k} hw={16} hh={16}><Van t={t} cycle={CYCLE.repair} /></Mover>;
  if (scene === 'both') {
    return (
      <>
        <Mover t={t} m={VAN_MOVE} k={k} hw={16} hh={16}><Van t={t} cycle={CYCLE.both} /></Mover>
        <Mover t={t} m={TB2_MOVE} k={k} hw={20} hh={20}><TowRig t={t} cycle={CYCLE.both} /></Mover>
      </>
    );
  }
  if (scene === 'tow') {
    return (
      <>
        <Mover t={t} m={TWA_MOVE} k={k} hw={20} hh={20}><TowRig t={t} cycle={CYCLE.tow} /></Mover>
        <Mover t={t} m={TWB_MOVE} k={k} hw={95} hh={40}>
          <G transform="translate(-48 -2) rotate(-5 30 -2)"><BrokenTruck t={t} cycle={CYCLE.tow} smoke={false} /></G>
          <Path d="M-18-14L-19-9" stroke={colors.ink} strokeWidth={1.6} strokeLinecap="round" />
          <TowRig t={t} cycle={CYCLE.tow} />
        </Mover>
      </>
    );
  }
  return null;
}

const SCENES: Record<Live, (p: { t: Clock }) => ReactNode> = { driver: DriverScene, repair: RepairScene, tow: TowScene, both: BothScene };
const LIVE = Object.keys(CYCLE) as Live[];

/** One scene layer: fades with `on`; its clock runs only while it is the active scene. */
function SceneLayer({ name, active, width }: { name: Live; active: boolean; width: number }) {
  const t = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const rm = isReduceMotion();
    Animated.timing(fade, { toValue: active ? 1 : 0, duration: rm ? 0 : 400, useNativeDriver: false }).start();
    if (!active) return;
    if (rm) { t.setValue(STILL[name]); return; }
    t.setValue(0);
    const loop = Animated.loop(Animated.timing(t, { toValue: CYCLE[name], duration: CYCLE[name] * 1000, easing: Easing.linear, useNativeDriver: false }));
    loop.start();
    return () => loop.stop();
  }, [active, name, t, fade]);

  const Scene = SCENES[name];
  const k = width / 390;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: fade }]}>
      <Svg width={width} height={width * (384 / 390)} viewBox="0 0 390 384"><Scene t={t} /></Svg>
      <Movers scene={name} t={t} k={k} />
    </Animated.View>
  );
}

export function WelcomeSceneView({ scene, width }: { scene: WelcomeScene; width: number }) {
  const wash = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(wash, { toValue: scene === 'idle' ? 0 : 0.5, duration: isReduceMotion() ? 0 : 400, useNativeDriver: false }).start();
  }, [scene, wash]);
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: colors.paper, opacity: wash }]} />
      {LIVE.map((name) => <SceneLayer key={name} name={name} active={scene === name} width={width} />)}
    </View>
  );
}

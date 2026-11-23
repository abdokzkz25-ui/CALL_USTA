import Svg, { Path, Circle, Polygon, Rect } from 'react-native-svg';

type Props = { size?: number; color?: string; strokeWidth?: number };
const base = { fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export function BackArrow({ size = 22, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M15 18l-6-6 6-6" />
    </Svg>
  );
}

export function Pin({ size = 20, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M12 21s7-7.58 7-12a7 7 0 10-14 0c0 4.42 7 12 7 12z" />
      <Circle cx={12} cy={9} r={2.5} />
    </Svg>
  );
}

export function Wrench({ size = 20, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M14.7 6.3a4 4 0 10-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 005.4-5.4l-2.8 2.8-2-2z" />
    </Svg>
  );
}

export function ChatBubble({ size = 20, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M21 11.5a8.38 8.38 0 01-.9 3.8 8.5 8.5 0 01-7.6 4.7 8.38 8.38 0 01-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 01-.9-3.8 8.5 8.5 0 014.7-7.6 8.38 8.38 0 013.8-.9h.5a8.48 8.48 0 018 8v.5z" />
    </Svg>
  );
}

export function Star({ size = 22, color = '#201d18', filled = false }: Props & { filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" fill={filled ? color : 'none'}>
      <Polygon points="12 2 15 9 22 9.5 16.5 14 18.5 21 12 17 5.5 21 7.5 14 2 9.5 9 9" />
    </Svg>
  );
}

export function Check({ size = 48, color = '#201d18', strokeWidth = 2.5 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M20 6L9 17l-5-5" />
    </Svg>
  );
}

export function Phone({ size = 20, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M22 16.9v3a2 2 0 01-2.2 2 19.8 19.8 0 01-8.6-3.1 19.5 19.5 0 01-6-6A19.8 19.8 0 012.1 4.2 2 2 0 014.1 2h3a2 2 0 012 1.7c.1.9.3 1.8.6 2.7a2 2 0 01-.5 2.1L8 9.7a16 16 0 006 6l1.2-1.2a2 2 0 012.1-.5c.9.3 1.8.5 2.7.6a2 2 0 011.7 2z" />
    </Svg>
  );
}

export function Clock({ size = 16, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M12 7v5l3 2" />
    </Svg>
  );
}

export function Lock({ size = 16, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Rect x={4} y={10} width={16} height={10} rx={2} />
      <Path d="M8 10V7a4 4 0 018 0v3" />
    </Svg>
  );
}

export function Translate({ size = 18, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M3 12h18M12 3a14 14 0 010 18M12 3a14 14 0 000 18" />
    </Svg>
  );
}

export function Send({ size = 18, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z" />
    </Svg>
  );
}

export function Siren({ size = 32, color = '#ffffff', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M12 2L2 21h20L12 2z" />
      <Path d="M12 9v5M12 17h.01" />
    </Svg>
  );
}

export function HomeIcon({ size = 20, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M3 10.5L12 3l9 7.5" />
      <Path d="M5 9.5V21h14V9.5" />
    </Svg>
  );
}

export function Bolt({ size = 20, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M13 2L3 14h7l-1 8 11-14h-7l1-6z" />
    </Svg>
  );
}

export function Camera({ size = 22, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M4 8a2 2 0 012-2h2l1.5-2h5L16 6h2a2 2 0 012 2v10a2 2 0 01-2 2H6a2 2 0 01-2-2V8z" />
      <Circle cx={12} cy={13} r={4} />
    </Svg>
  );
}

export function Truck({ size = 28, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Rect x={1} y={7} width={13} height={9} rx={1} />
      <Path d="M14 10h4l3 3v3h-7z" />
      <Circle cx={5.5} cy={18} r={1.8} />
      <Circle cx={17.5} cy={18} r={1.8} />
    </Svg>
  );
}

// §1's new Towing Company role — a Truck with a tow hook/chain, so the
// role card reads as visually distinct from the driver's plain Truck.
export function TowTruck({ size = 28, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Rect x={1} y={7} width={11} height={9} rx={1} />
      <Path d="M12 9h2v5h-2z" />
      <Path d="M14 12h3l3 3v1h-6z" />
      <Path d="M9 7v-2a1 1 0 0 1 1 -1h1" />
      <Circle cx={5.5} cy={18} r={1.8} />
      <Circle cx={17.5} cy={18} r={1.8} />
    </Svg>
  );
}

export function IdCard({ size = 24, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Rect x={2} y={5} width={20} height={14} rx={2} />
      <Circle cx={8} cy={11} r={2} />
      <Path d="M5 16c.5-1.5 1.8-2.4 3-2.4s2.5.9 3 2.4M14 9h5M14 13h5" />
    </Svg>
  );
}

export function Mic({ size = 18, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M12 1a4 4 0 00-4 4v6a4 4 0 008 0V5a4 4 0 00-4-4z" />
      <Path d="M19 10v1a7 7 0 01-14 0v-1M12 18v4" />
    </Svg>
  );
}

export function Gear({ size = 20, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Circle cx={12} cy={12} r={3} />
      <Path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09a1.65 1.65 0 00-1-1.51 1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09a1.65 1.65 0 001.51-1 1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
    </Svg>
  );
}

export function Globe({ size = 20, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Circle cx={12} cy={12} r={9} />
      <Path d="M3 12h18M12 3c2.5 2.5 3.8 5.7 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.7-3.8-9S9.5 5.5 12 3z" />
    </Svg>
  );
}

export function XClose({ size = 20, color = '#201d18', strokeWidth = 2.5 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M18 6L6 18M6 6l12 12" />
    </Svg>
  );
}

/** Shared mark for every Usta Çağır AI assistant (Yol Asistanı, voice-to-quote,
 * job status): a speech bubble with a spark — "talk, and it helps". */
export function AgentSpark({ size = 20, color = '#201d18', strokeWidth = 2 }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" {...base} stroke={color} strokeWidth={strokeWidth}>
      <Path d="M20 12.5a7.5 7.5 0 01-11.1 6.6L4 20.5l1.4-4.6A7.5 7.5 0 1120 12.5z" />
      <Path d="M12.5 8.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill={color} strokeWidth={1} />
    </Svg>
  );
}

/** AgentSpark on the brand-orange tile — the assistant's "avatar". */
export function AgentBadge({ size = 32 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      <Rect x={0} y={0} width={32} height={32} rx={9} fill="#d6531c" />
      <Path d="M25 16.5a8.5 8.5 0 01-12.6 7.5L7 25.5l1.6-5.2A8.5 8.5 0 1125 16.5z" fill="none" stroke="#ffffff" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M16.5 11.5l1.1 2.6 2.6 1.1-2.6 1.1-1.1 2.6-1.1-2.6-2.6-1.1 2.6-1.1z" fill="#ffffff" />
    </Svg>
  );
}

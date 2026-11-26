import { PropsWithChildren, useRef, useState } from 'react';
import { Animated, KeyboardAvoidingView, LayoutChangeEvent, Modal, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { UstaBust, BotRole } from './UstaBust';
import { colors, fonts } from '../theme';
import { useI18n } from '../i18n';
import { useAssistantEnabled } from '../lib/assistantPref';

// Floating Usta Bot bust (Flow.dc.html on the agents canvas): sits in a
// corner, can be dragged anywhere and snaps to the nearer side on release;
// a tap opens the assistant sheet. Hidden when switched off in Settings.
const S = 76;
const M = 12;
// ponytail: position remembered for this app session only.
const lastPos: Partial<Record<BotRole, { x: number; y: number }>> = {};

type Props = PropsWithChildren<{
  role: BotRole;
  /** Where it starts, in px from the top of the screen area; it starts on the right edge. */
  initialY: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Sheet title shown next to Close. */
  title?: string;
}>;

export function AssistantFab({ role, initialY, open, onOpenChange, title, children }: Props) {
  const { t, isRTL } = useI18n();
  const enabled = useAssistantEnabled();
  const [area, setArea] = useState<{ w: number; h: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const pos = useRef(new Animated.ValueXY()).current;
  const at = useRef({ x: 0, y: 0 });
  const start = useRef({ x: 0, y: 0 });
  const areaRef = useRef(area);
  areaRef.current = area;
  const openRef = useRef(onOpenChange);
  openRef.current = onOpenChange;

  const onLayout = (e: LayoutChangeEvent) => {
    const { width: w, height: h } = e.nativeEvent.layout;
    if (!area) {
      const p = lastPos[role] ?? { x: isRTL ? M : w - S - M, y: Math.max(M, Math.min(h - S - M, initialY)) };
      at.current = p;
      pos.setValue(p);
    }
    setArea({ w, h });
  };

  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { start.current = at.current; },
      onPanResponderMove: (_, g) => {
        if (Math.abs(g.dx) + Math.abs(g.dy) > 6) setDragging(true);
        pos.setValue({ x: start.current.x + g.dx, y: start.current.y + g.dy });
      },
      onPanResponderRelease: (_, g) => {
        setDragging(false);
        if (Math.abs(g.dx) + Math.abs(g.dy) <= 6) {
          pos.setValue(start.current);
          openRef.current(true);
          return;
        }
        const a = areaRef.current;
        if (!a) return;
        const x = start.current.x + g.dx + S / 2 < a.w / 2 ? M : a.w - S - M;
        const y = Math.max(M, Math.min(a.h - S - M, start.current.y + g.dy));
        at.current = { x, y };
        lastPos[role] = at.current;
        Animated.spring(pos, { toValue: at.current, friction: 7, useNativeDriver: false }).start();
      },
      onPanResponderTerminate: () => { setDragging(false); pos.setValue(at.current); },
    }),
  ).current;

  if (!enabled) return null;

  return (
    <>
      <View style={StyleSheet.absoluteFill} pointerEvents="box-none" onLayout={onLayout}>
        {area && (
          <Animated.View
            {...pan.panHandlers}
            accessible
            accessibilityRole="button"
            accessibilityLabel={t('bot.talk')}
            onAccessibilityTap={() => onOpenChange(true)}
            style={[st.fab, { transform: [...pos.getTranslateTransform(), { scale: dragging ? 1.08 : 1 }] }]}
          >
            <UstaBust role={role} size={S - 6} expr={dragging ? 'surprised' : 'neutral'} />
          </Animated.View>
        )}
      </View>

      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => onOpenChange(false)}>
        <KeyboardAvoidingView style={st.sheet} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={[st.top, isRTL && st.rev]}>
            <Text style={[st.title, { textAlign: isRTL ? 'right' : 'left' }]}>{title}</Text>
            <Pressable onPress={() => onOpenChange(false)} hitSlop={12} accessibilityRole="button">
              <Text style={st.close}>{t('bot.close')}</Text>
            </Pressable>
          </View>
          <View style={st.body}>{children}</View>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

const st = StyleSheet.create({
  fab: {
    position: 'absolute', left: 0, top: 0, width: S, height: S, borderRadius: S / 2, zIndex: 20,
    backgroundColor: '#fff', borderWidth: 2, borderColor: colors.ink, alignItems: 'center', justifyContent: 'flex-end', overflow: 'hidden',
  },
  sheet: { flex: 1, backgroundColor: colors.paper },
  top: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 4 },
  rev: { flexDirection: 'row-reverse' },
  title: { flex: 1, fontFamily: fonts.displayBold, fontSize: 20, color: colors.ink },
  close: { fontFamily: fonts.bodySemi, fontSize: 15, color: colors.muted },
  body: { flex: 1, paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
});

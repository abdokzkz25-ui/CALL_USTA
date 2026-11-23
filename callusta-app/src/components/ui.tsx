import { PropsWithChildren, ReactNode, useState } from 'react';
import { ActivityIndicator, Animated, Modal, Pressable, StyleSheet, StyleProp, Text, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavigationProp } from '@react-navigation/native';
import { colors, fonts, radii } from '../theme';
import { BackArrow, Check, Globe } from './Icon';
import { useI18n, languages } from '../i18n';
import { DemoMenu } from './DemoMenu';
import { usePressScale } from './Motion';
import { RootStackParamList } from '../navigation/types';

export function Screen({ children, navigation }: PropsWithChildren<{ navigation?: NavigationProp<RootStackParamList> }>) {
  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      {children}
      {navigation && <DemoMenu navigation={navigation} />}
    </SafeAreaView>
  );
}

export function TopBar({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <View style={styles.topbar}>
      {onBack ? (
        <Pressable onPress={onBack} hitSlop={12}>
          <BackArrow />
        </Pressable>
      ) : (
        <View style={{ width: 22 }} />
      )}
      <Text style={styles.topbarTitle}>{title}</Text>
    </View>
  );
}

export function Card({ children, style }: PropsWithChildren<{ style?: StyleProp<ViewStyle> }>) {
  return <View style={[styles.card, style]}>{children}</View>;
}

type ButtonVariant = 'primary' | 'dark' | 'secondary' | 'ghost' | 'danger';
type ButtonSize = 'sm' | 'md' | 'lg';

/** Sol design-system button (mockup .btn). The pressed-edge look is a
 * 3px darker bottom border on primary/dark. */
export function Button({ label, onPress, variant = 'primary', size = 'md', disabled, loading, icon, iconAfter, block, children }: PropsWithChildren<{
  label?: string; onPress?: () => void; variant?: ButtonVariant; size?: ButtonSize;
  disabled?: boolean; loading?: boolean; icon?: ReactNode; iconAfter?: boolean; block?: boolean;
}>) {
  const press = usePressScale();
  const off = disabled || loading;
  const v = off && !loading ? btn.disabled : btn[variant];
  const textColor = off && !loading ? colors.muted : btnText[variant];
  return (
    <Animated.View style={[press.style, block && { alignSelf: 'stretch' }]}>
      <Pressable
        onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} disabled={off}
        accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!loading }}
        style={[btn.base, btn[size], v, iconAfter && { flexDirection: 'row-reverse' }]}
      >
        {loading ? <ActivityIndicator color={textColor} /> : icon}
        {children ?? (label ? <Text style={[btn.text, btnTextSize[size], { color: textColor }]}>{label}</Text> : null)}
      </Pressable>
    </Animated.View>
  );
}

export function Chip({ label, selected, onPress, icon }: { label: string; selected?: boolean; onPress?: () => void; icon?: ReactNode }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!selected }} style={[styles.chip, selected && styles.chipOn]}>
      {icon}
      <Text style={[styles.chipText, selected && { color: colors.paper }]}>{label}</Text>
    </Pressable>
  );
}

/** An icon, or a function of the selected state (selected icons turn accent). */
type IconSlot = ReactNode | ((selected: boolean) => ReactNode);
const renderIcon = (icon: IconSlot, selected: boolean) => (typeof icon === 'function' ? icon(selected) : icon);

/** Big selectable card (welcome role tiles): icon on top, label, optional sub.
 * Selected = accent border + check badge. */
export function SelectTile({ icon, label, sub, selected, onPress, accessibilityLabel }: {
  icon: IconSlot; label: string; sub?: string; selected: boolean; onPress: () => void; accessibilityLabel?: string;
}) {
  const { isRTL } = useI18n();
  const align = isRTL ? 'right' : 'left';
  return (
    <Pressable
      onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} accessibilityLabel={accessibilityLabel ?? label}
      style={[styles.tile, selected && styles.tileOn, isRTL && { alignItems: 'flex-end' }]}
    >
      <View style={[styles.tileIcon, selected && { backgroundColor: colors.ink }]}>{renderIcon(icon, selected)}</View>
      <Text style={[styles.tileLabel, { textAlign: align }]}>{label}</Text>
      {sub ? <Text style={[styles.tileSub, { textAlign: align }]} numberOfLines={2}>{sub}</Text> : null}
      {selected && (
        <View style={[styles.tileCheck, isRTL ? { left: 10 } : { right: 10 }]}>
          <Check size={13} color="#fff" strokeWidth={3.5} />
        </View>
      )}
    </Pressable>
  );
}

/** Equal-width single-choice control (mockup .seg). Labels may wrap to 2 lines. */
export function Segmented<T extends string>({ options, value, onChange }: {
  options: { value: T; label: string; icon?: IconSlot }[]; value: T | null; onChange: (v: T) => void;
}) {
  const { isRTL } = useI18n();
  return (
    <View accessibilityRole="radiogroup" style={[styles.seg, isRTL && { flexDirection: 'row-reverse' }]}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value} onPress={() => onChange(o.value)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={[styles.segOpt, on && styles.segOn]}
          >
            {o.icon && renderIcon(o.icon, on)}
            <Text style={[styles.segText, on && { color: colors.paper }]} numberOfLines={2}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PrimaryButton({ label, onPress, disabled }: { label: string; onPress?: () => void; disabled?: boolean }) {
  return <Button label={label} onPress={onPress} disabled={disabled} variant="primary" size="lg" block />;
}

export function OutlineButton({ label, onPress, children }: PropsWithChildren<{ label?: string; onPress?: () => void }>) {
  return <Button label={label} onPress={onPress} variant="secondary" size="lg" block>{children}</Button>;
}

export function Muted({ children, center }: PropsWithChildren<{ center?: boolean }>) {
  return <Text style={[styles.muted, center && { textAlign: 'center' }]}>{children}</Text>;
}

// Dashboard-header language switcher, so changing language doesn't require
// finding it inside Settings.
export function LangButton() {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable style={styles.langBtn} onPress={() => setOpen(true)} hitSlop={10}>
        <Globe size={16} color={colors.muted} />
        <Text style={styles.langBtnText}>{lang.toUpperCase()}</Text>
      </Pressable>
      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.langBackdrop} onPress={() => setOpen(false)}>
          <View style={[styles.card, styles.langSheet]}>
            {languages.map((l) => (
              <Pressable
                key={l.code}
                style={styles.langRow}
                onPress={() => {
                  setLang(l.code);
                  setOpen(false);
                }}
              >
                <Text style={styles.langRowText}>{l.nativeName}</Text>
                {lang === l.code && <Check size={18} color={colors.accentDark} strokeWidth={3} />}
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  langBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 8, borderWidth: 1.5, borderColor: colors.line, borderRadius: 999 },
  langBtnText: { fontSize: 12, fontWeight: '700', color: colors.ink },
  langBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 40 },
  langSheet: { padding: 0 },
  langRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, paddingHorizontal: 16 },
  langRowText: { fontSize: 15, color: colors.ink, fontWeight: '600' },
  screen: { flex: 1, backgroundColor: colors.paper },
  topbar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  topbarTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  card: { backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.panelLine, borderRadius: 18, padding: 16 },
  chip: { height: 44, paddingHorizontal: 14, borderRadius: 12, borderWidth: 1.5, borderColor: colors.line, backgroundColor: colors.paper, flexDirection: 'row', alignItems: 'center', gap: 6 },
  chipOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  chipText: { fontFamily: fonts.bodySemi, fontSize: 14, color: colors.ink },
  muted: { color: colors.muted, fontSize: 13 },
  tile: { flex: 1, minHeight: 112, padding: 14, gap: 6, borderRadius: 18, borderWidth: 1, borderColor: colors.panelLine, backgroundColor: colors.paper },
  tileOn: { borderWidth: 2, borderColor: colors.accent, padding: 13 },
  tileIcon: { width: 44, height: 44, borderRadius: 12, backgroundColor: colors.panel, alignItems: 'center', justifyContent: 'center', marginBottom: 2 },
  tileLabel: { fontFamily: fonts.displayBold, fontSize: 17, color: colors.ink },
  tileSub: { fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: colors.muted },
  tileCheck: { position: 'absolute', top: 10, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', gap: 8 },
  segOpt: { flex: 1, minHeight: 56, borderRadius: 14, backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.panelLine, alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 8 },
  segOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  segText: { fontFamily: fonts.bodySemi, fontSize: 13, lineHeight: 16, color: colors.ink, textAlign: 'center' },
});

const btn = StyleSheet.create({
  base: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  sm: { height: 44, borderRadius: 12, paddingHorizontal: 14 },
  md: { height: 48, borderRadius: 14, paddingHorizontal: 20 },
  lg: { height: 60, borderRadius: 16, paddingHorizontal: 24 },
  primary: { backgroundColor: colors.accent, borderBottomWidth: 3, borderBottomColor: colors.accentDark },
  dark: { backgroundColor: colors.ink, borderBottomWidth: 3, borderBottomColor: '#000' },
  secondary: { backgroundColor: colors.panel, borderWidth: 1, borderColor: colors.panelLine },
  ghost: { backgroundColor: 'transparent' },
  danger: { backgroundColor: colors.paper, borderWidth: 1.5, borderColor: colors.danger },
  disabled: { backgroundColor: colors.canvas },
  text: { fontFamily: fonts.bodySemi },
});
const btnTextSize = StyleSheet.create({
  sm: { fontSize: 14 },
  md: { fontSize: 16 },
  lg: { fontSize: 18, fontFamily: fonts.bodyBold },
});
const btnText: Record<ButtonVariant, string> = {
  primary: colors.accentInk, dark: colors.paper, secondary: colors.ink, ghost: colors.accentDark, danger: colors.danger,
};

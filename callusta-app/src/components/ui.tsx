import { PropsWithChildren } from 'react';
import { Animated, Pressable, StyleSheet, StyleProp, Text, View, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NavigationProp } from '@react-navigation/native';
import { colors, radii } from '../theme';
import { BackArrow } from './Icon';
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

export function PrimaryButton({ label, onPress, disabled }: { label: string; onPress?: () => void; disabled?: boolean }) {
  const press = usePressScale();
  return (
    <Animated.View style={press.style}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} disabled={disabled} style={[styles.btn, styles.btnPrimary, disabled && { opacity: 0.5 }]}>
        <Text style={styles.btnPrimaryText}>{label}</Text>
      </Pressable>
    </Animated.View>
  );
}

export function OutlineButton({ label, onPress, children }: PropsWithChildren<{ label?: string; onPress?: () => void }>) {
  const press = usePressScale();
  return (
    <Animated.View style={press.style}>
      <Pressable onPress={onPress} onPressIn={press.onPressIn} onPressOut={press.onPressOut} style={[styles.btn, styles.btnOutline]}>
        {children ?? <Text style={styles.btnOutlineText}>{label}</Text>}
      </Pressable>
    </Animated.View>
  );
}

export function Muted({ children, center }: PropsWithChildren<{ center?: boolean }>) {
  return <Text style={[styles.muted, center && { textAlign: 'center' }]}>{children}</Text>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.paper },
  topbar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12 },
  topbarTitle: { fontSize: 17, fontWeight: '700', color: colors.ink },
  card: { backgroundColor: colors.panel, borderWidth: 2, borderColor: colors.panelLine, borderRadius: radii.lg, padding: 16 },
  btn: { height: 52, borderRadius: radii.md, alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: colors.ink, flexDirection: 'row', gap: 8 },
  btnPrimary: { backgroundColor: colors.accent },
  btnPrimaryText: { color: colors.accentInk, fontWeight: '700', fontSize: 15 },
  btnOutline: { backgroundColor: colors.paper },
  btnOutlineText: { color: colors.ink, fontWeight: '700', fontSize: 15 },
  muted: { color: colors.muted, fontSize: 13 },
});

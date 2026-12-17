import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text } from 'react-native';
import { colors, radii } from '../theme';
import { Bolt } from './Icon';

// Simulates the push-notification-style banner SAD §4 lists as a V1
// feature — nothing in the app previously *felt* like a push, screens
// just silently changed. Plain module-level pub-sub (one listener, since
// ToastHost is mounted once at the App.tsx root) rather than Context —
// this is fire-and-forget, no component needs to read toast state.
type Listener = (message: string) => void;
let listener: Listener | null = null;
let early: string | null = null; // sent while the app was still starting

export function notify(message: string) {
  if (listener) listener(message);
  else early = message;
}

export function ToastHost() {
  const [message, setMessage] = useState<string | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    listener = (m) => setMessage(m);
    if (early) setMessage(early);
    early = null;
    return () => {
      listener = null;
    };
  }, []);

  useEffect(() => {
    if (!message) return;
    Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }).start();
    const id = setTimeout(() => {
      Animated.timing(opacity, { toValue: 0, duration: 250, useNativeDriver: true }).start(() => setMessage(null));
    }, 2800);
    return () => clearTimeout(id);
  }, [message]);

  if (!message) return null;

  return (
    <Animated.View style={[styles.toast, { opacity }]} pointerEvents="none">
      <Bolt size={16} color={colors.accent} />
      <Text style={styles.text} numberOfLines={2}>{message}</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  toast: {
    position: 'absolute',
    top: 54,
    left: 16,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.ink,
    borderRadius: radii.lg,
    paddingVertical: 12,
    paddingHorizontal: 16,
    zIndex: 100,
    elevation: 8,
  },
  text: { color: '#fff', fontSize: 13, fontWeight: '600', flex: 1 },
});

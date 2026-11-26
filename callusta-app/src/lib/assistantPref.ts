import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Usta Bot on/off, per device. Default on.
// ponytail: plain device toggle; gate on the account's plan when PRO ships.
const KEY = 'ustaBot.enabled';
let enabled = true;
const subs = new Set<(v: boolean) => void>();

AsyncStorage.getItem(KEY)
  .then((v) => { if (v === 'false') setAssistantEnabled(false); })
  .catch(() => undefined);

export function setAssistantEnabled(v: boolean) {
  enabled = v;
  subs.forEach((f) => f(v));
  AsyncStorage.setItem(KEY, String(v)).catch(() => undefined);
}

export function useAssistantEnabled() {
  const [v, setV] = useState(enabled);
  useEffect(() => {
    subs.add(setV);
    setV(enabled);
    return () => { subs.delete(setV); };
  }, []);
  return v;
}

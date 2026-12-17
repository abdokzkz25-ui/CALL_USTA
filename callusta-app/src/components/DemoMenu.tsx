import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { NavigationProp } from '@react-navigation/native';
import { RootStackParamList, demoMenuScreens } from '../navigation/types';
import { colors, radii } from '../theme';
import { runScenario, scenarios } from '../data/demoScenarios';
import { isSupabaseConfigured } from '../lib/supabase';

// On-device jump menu for the presenter — lets the pitch skip straight
// to a screen (especially the edge cases, which don't occur naturally
// against fixture data) without replaying the whole flow live.
export function DemoMenu({ navigation }: { navigation: NavigationProp<RootStackParamList> }) {
  const [open, setOpen] = useState(false);
  if (isSupabaseConfigured) return null; // sample data only; never for real accounts

  return (
    <>
      <Pressable style={styles.fab} onPress={() => setOpen(true)} hitSlop={10}>
        <Text style={styles.fabText}>⋯</Text>
      </Pressable>
      <Modal visible={open} animationType="fade" transparent onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <ScrollView>
              <Text style={styles.title}>Scenarios · sample data</Text>
              {scenarios.map((s) => (
                <Pressable
                  key={s.label}
                  style={styles.row}
                  onPress={() => {
                    setOpen(false);
                    const { route, params } = runScenario(s);
                    // Same loose typing as the screen list below.
                    (navigation as unknown as { navigate: (route: string, params?: object) => void }).navigate(route, params);
                  }}
                >
                  <Text style={styles.rowText}>{s.label}</Text>
                </Pressable>
              ))}
              <Text style={[styles.title, { marginTop: 20 }]}>Jump to screen</Text>
              {demoMenuScreens.map((s) => (
                <Pressable
                  key={s.label}
                  style={styles.row}
                  onPress={() => {
                    setOpen(false);
                    // Loosely typed on purpose: this menu fans out to every
                    // route (several with differing param shapes) from one
                    // generic list, which React Navigation's per-route
                    // overloads can't express.
                    (navigation as unknown as { navigate: (route: string, params?: object) => void }).navigate(s.route, s.params);
                  }}
                >
                  <Text style={styles.rowText}>{s.label}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute', right: 14, bottom: 14, width: 34, height: 34, borderRadius: 17,
    backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', opacity: 0.55, zIndex: 10,
  },
  fabText: { color: '#fff', fontSize: 16, fontWeight: '700', marginTop: -8 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)', justifyContent: 'flex-end' },
  sheet: { backgroundColor: colors.paper, borderTopLeftRadius: radii.xl, borderTopRightRadius: radii.xl, padding: 20, maxHeight: '70%', borderWidth: 2, borderColor: colors.ink, borderBottomWidth: 0 },
  title: { fontWeight: '700', fontSize: 16, color: colors.ink, marginBottom: 12 },
  row: { paddingVertical: 14, borderBottomWidth: 1, borderColor: colors.panelLine },
  rowText: { fontSize: 15, color: colors.ink },
});

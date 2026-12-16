import { StyleSheet, Text, View } from 'react-native';
import { colors, radii } from '../theme';
import { Coord } from '../data/fixtures';

// MapLibre native has no web build; show the pin list instead of crashing.
export function DemoMap({ pins, height = 220 }: { pins: { id: string; coord: Coord; label: string; kind: 'you' | 'mechanic' }[]; route?: Coord[]; height?: number }) {
  return (
    <View style={[styles.wrap, { height }]}>
      {pins.map((p) => (
        <Text key={p.id} style={styles.t}>{p.label}</Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radii.lg, borderWidth: 2, borderColor: colors.panelLine, padding: 12, justifyContent: 'center', backgroundColor: colors.paper },
  t: { color: colors.ink },
});

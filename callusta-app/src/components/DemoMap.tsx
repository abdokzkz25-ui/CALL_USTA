import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { colors, radii } from '../theme';
import { Coord } from '../data/fixtures';

type Pin = { id: string; coord: Coord; label: string; kind: 'you' | 'mechanic' };

export function DemoMap({ pins, route, height = 220 }: { pins: Pin[]; route?: Coord[]; height?: number }) {
  const coords = pins.map((p) => p.coord);
  const lats = coords.map((c) => c.latitude);
  const lngs = coords.map((c) => c.longitude);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const midLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  const spreadLat = Math.max(...lats) - Math.min(...lats);
  const spreadLng = Math.max(...lngs) - Math.min(...lngs);

  return (
    <View style={[styles.wrap, { height }]}>
      <MapView
        style={StyleSheet.absoluteFill}
        initialRegion={{
          latitude: midLat,
          longitude: midLng,
          latitudeDelta: Math.max(spreadLat * 1.8, 0.04),
          longitudeDelta: Math.max(spreadLng * 1.8, 0.04),
        }}
      >
        {/* Always pass copies: RN deep-freezes objects handed to native views in
            dev, and pins share live objects (driverCoord, provider positions)
            that setDriverPin()/the demo DB mutate later. */}
        {pins.map((p) => (
          <Marker
            key={p.id}
            coordinate={{ ...p.coord }}
            title={p.label}
            pinColor={p.kind === 'you' ? '#2a6df5' : colors.accentDark}
          />
        ))}
        {route && route.length > 1 && <Polyline coordinates={route.map((c) => ({ ...c }))}strokeColor={colors.accentDark} strokeWidth={3} lineDashPattern={[6, 6]} />}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radii.lg, borderWidth: 2, borderColor: colors.panelLine, overflow: 'hidden' },
});

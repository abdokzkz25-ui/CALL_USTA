import { StyleSheet, Text, View } from 'react-native';
import { Camera, GeoJSONSource, Layer, Map, ViewAnnotation } from '@maplibre/maplibre-react-native';
import { colors, radii } from '../theme';
import { Coord } from '../data/fixtures';
import { MAP_STYLE } from './mapStyle';

type Pin = { id: string; coord: Coord; label: string; kind: 'you' | 'mechanic' };

export function DemoMap({ pins, route, height = 220 }: { pins: Pin[]; route?: Coord[]; height?: number }) {
  const lats = pins.map((p) => p.coord.latitude);
  const lngs = pins.map((p) => p.coord.longitude);
  const midLat = (Math.min(...lats) + Math.max(...lats)) / 2;
  const midLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  const halfLat = Math.max((Math.max(...lats) - Math.min(...lats)) * 0.9, 0.02);
  const halfLng = Math.max((Math.max(...lngs) - Math.min(...lngs)) * 0.9, 0.02);

  return (
    <View style={[styles.wrap, { height }]}>
      <Map style={StyleSheet.absoluteFill} mapStyle={MAP_STYLE} attribution>
        <Camera initialViewState={{ bounds: [midLng - halfLng, midLat - halfLat, midLng + halfLng, midLat + halfLat] }} />
        {route && route.length > 1 && (
          <GeoJSONSource
            id="route"
            data={{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: route.map((c) => [c.longitude, c.latitude]) } }}
          >
            <Layer id="route-line" type="line" paint={{ 'line-color': colors.accentDark, 'line-width': 3, 'line-dasharray': [2, 2] }} />
          </GeoJSONSource>
        )}
        {pins.map((p) => (
          <ViewAnnotation key={p.id} id={p.id} lngLat={[p.coord.longitude, p.coord.latitude]}>
            <View accessibilityLabel={p.label} style={[styles.dot, { backgroundColor: p.kind === 'you' ? '#2a6df5' : colors.accentDark }]} />
          </ViewAnnotation>
        ))}
      </Map>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { borderRadius: radii.lg, borderWidth: 2, borderColor: colors.panelLine, overflow: 'hidden' },
  dot: { width: 18, height: 18, borderRadius: 9, borderWidth: 3, borderColor: '#fff' },
});

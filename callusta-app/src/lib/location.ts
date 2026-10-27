import * as Location from 'expo-location';
import { Coord } from '../data/fixtures';

export type Fix = { coord: Coord; accuracyM: number | null; timestamp: number };

/** Requests foreground permission (if not already granted) and returns
 * the device's current position with its accuracy and timestamp, or null
 * if denied/unavailable — callers degrade gracefully (manual pin, or no
 * real location shown) rather than throwing, since this also runs from
 * polling loops that shouldn't crash a screen over a missing permission. */
export async function getFix(accuracy = Location.Accuracy.Balanced): Promise<Fix | null> {
  try {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return null;
    // A high-accuracy fix can take minutes indoors on Android; after 10 s
    // fall back to the OS's last known position rather than leaving the
    // driver with no pin (and no way to request help) the whole time.
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 10_000));
    const position =
      (await Promise.race([Location.getCurrentPositionAsync({ accuracy }), timeout])) ??
      (await Location.getLastKnownPositionAsync());
    if (!position) return null;
    return {
      coord: { latitude: position.coords.latitude, longitude: position.coords.longitude },
      accuracyM: position.coords.accuracy ?? null,
      timestamp: position.timestamp,
    };
  } catch {
    return null;
  }
}

export async function getCurrentCoord(): Promise<Coord | null> {
  return (await getFix())?.coord ?? null;
}

/** Best-effort "street, district, city" for the pin — '' when the
 * platform geocoder has nothing (offline, emulator, open motorway). */
export async function reverseGeocodeLabel(coord: Coord): Promise<string> {
  try {
    const [a] = await Location.reverseGeocodeAsync(coord);
    if (!a) return '';
    return [a.street ?? a.name, a.district ?? a.subregion, a.city ?? a.region].filter(Boolean).join(', ');
  } catch {
    return '';
  }
}

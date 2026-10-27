// Demo mode — local stand-in for Supabase Auth. Accounts live in
// demoDb.profiles (in memory, reset on every reload). Logging in with an
// email that doesn't exist yet creates it on the spot for the role picked
// on Welcome, so any email/password gets you in; the seeded accounts
// (password `demo1234`) are there for the flows that need a fleet link:
//   driver@demo.callusta · fleet@demo.callusta · mechanic@demo.callusta · tow@demo.callusta
import { db, newId, DemoRole, ProfileRow } from '../data/demoDb';

let currentUserId: string | null = null;

export function getUserId(): string | null {
  return currentUserId;
}

export function requireUserId(): string {
  if (!currentUserId) throw new Error('Not signed in');
  return currentUserId;
}

export function getProfile(id: string | null = currentUserId): ProfileRow | null {
  return db.profiles.find((p) => p.id === id) ?? null;
}

export function getCurrentRole(): DemoRole | null {
  return getProfile()?.role ?? null;
}

export function signIn(email: string, password: string, role: DemoRole): { error: 'wrongPassword' | 'roleMismatch' | null } {
  const existing = db.profiles.find((p) => p.email.toLowerCase() === email.toLowerCase());
  if (!existing) {
    signUp(email, password, role, email.split('@')[0]);
    return { error: null };
  }
  if (existing.password !== password) return { error: 'wrongPassword' };
  if (existing.role !== role) return { error: 'roleMismatch' };
  currentUserId = existing.id;
  return { error: null };
}

export function signUp(email: string, password: string, role: DemoRole, fullName: string): { error: 'emailTaken' | null } {
  if (db.profiles.some((p) => p.email.toLowerCase() === email.toLowerCase())) return { error: 'emailTaken' };
  const id = newId('user');
  db.profiles.push({
    id,
    email,
    password,
    role,
    full_name: fullName,
    fleet_id: null,
    employment_type: null,
    declared_fleet_name: null,
    declared_fleet_mc_dot: null,
  });
  if (role === 'mechanic') {
    db.mechanic_profiles.push({
      id, services: [], service_radius_km: 50, mobile_capable: true, years_experience: null, offers_towing: false,
      shop_address: null, shop_lat: null, shop_lng: null, rating_avg: null, availability: false, lat: null, lng: null,
    });
  } else if (role === 'towing_company') {
    db.towing_company_profiles.push({ id, service_area_km: 50, vehicle_types: [], fleet_size: null, pricing_basis: null, availability: false });
  }
  currentUserId = id;
  return { error: null };
}

export function signOut() {
  currentUserId = null;
}

export function updatePassword(password: string) {
  const profile = getProfile();
  if (profile) profile.password = password;
}

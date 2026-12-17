// Saves what a person told us about themselves, and decides where they land.
// Both data layers live here (demo in memory, real in Supabase) so the screens
// do not need to know which one is running.
import { db, newId } from '../data/demoDb';
import { setDriverPin } from '../data/fixtures';
import { setPreviewJobId, switchActiveJobTo } from '../data/jobsRepository';
import { getProfile, getUserId } from './demoAuth';
import { entryFor, jobToResume, type Entry } from './entryRoute';
import { redeemPendingInviteIfAny } from './fleetInvite';
import { chooseInitialRole, loadLiveRole } from './googleAuth';
import { liveUserId } from './liveUser';
import { roleHome } from './roleRoute';
import type { LiveSignupProfile, TowVehicleType } from './signupProfile';
import { supabase } from './supabase';
import type { Role } from '../navigation/types';
import { vehicleFromRow, vehicleProblem, vehicleToRow, type VehicleForm } from './vehicle';

type Ok = { error: unknown };

// ---------- Vehicle ----------
/** The vehicle on file; null when it could not be read (no connection). */
export async function loadVehicle(): Promise<VehicleForm | null> {
  if (!supabase) return vehicleFromRow(db.vehicles.filter((v) => v.driver_id === getUserId()).at(-1));
  const { data, error } = await supabase.from('vehicles').select('type, make, model, year, plate')
    .eq('driver_id', liveUserId() ?? '').order('created_at', { ascending: false }).limit(1).maybeSingle();
  return error ? null : vehicleFromRow(data);
}

/** One vehicle per driver: changes the one on file, or adds the first. Safe to repeat. */
export async function saveVehicle(form: VehicleForm): Promise<boolean> {
  const row = vehicleToRow(form);
  if (!supabase) {
    const driver_id = getUserId();
    if (!driver_id) return false;
    const existing = db.vehicles.filter((v) => v.driver_id === driver_id).at(-1);
    if (existing) Object.assign(existing, row);
    else db.vehicles.push({ id: newId('vehicle'), driver_id, ...row });
    return true;
  }
  const uid = liveUserId();
  if (!uid) return false;
  const found = await supabase.from('vehicles').select('id').eq('driver_id', uid).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (found.error) return false;
  const { error }: Ok = found.data
    ? await supabase.from('vehicles').update(row).eq('id', found.data.id)
    : await supabase.from('vehicles').insert({ driver_id: uid, ...row });
  return !error;
}

const vehicleOf = (p: Extract<LiveSignupProfile, { role: 'driver' }>): VehicleForm =>
  ({ type: p.truckType ?? null, make: p.truckMake, model: p.truckModel, year: p.truckYear, plate: p.truckPlate });

// ---------- Sign-up details ----------
const km2mi = (km: number) => Math.round(km * 0.621371);
const numberOrNull = (s: string) => (s ? Number(s) : null);

export async function saveSignupProfile(p: LiveSignupProfile): Promise<boolean> {
  if (!supabase) return saveDemoProfile(p);
  const uid = liveUserId();
  if (!uid) return false;
  if (p.role === 'driver') {
    // A fleet invite supersedes a self-declared fleet.
    const declared = !p.inviteToken && p.employmentType === 'company-driver';
    const { error } = await supabase.from('profiles').update({
      employment_type: p.inviteToken ? 'company-driver' : p.employmentType,
      declared_fleet_name: declared ? p.fleetName : null,
      declared_fleet_mc_dot: declared ? p.fleetDot : null,
    }).eq('id', uid);
    if (error) return false;
    // An account made before the vehicle was required is asked on the next screen.
    return vehicleProblem(vehicleOf(p)) ? true : saveVehicle(vehicleOf(p));
  }
  if (p.role === 'mechanic') {
    const { error } = await supabase.from('mechanic_profiles').update({
      services: p.services.map((s) => s.toLowerCase()),
      service_radius_mi: km2mi(p.radius),
      mobile_capable: p.mobileCapable,
      years_experience: numberOrNull(p.years),
      offers_towing: p.offersTowing,
      shop_address: p.shopAddress || null,
      shop_lat: p.shopCoord?.latitude ?? null,
      shop_lng: p.shopCoord?.longitude ?? null,
    }).eq('id', uid);
    return !error;
  }
  const vehicleType: Record<TowVehicleType, string> = { flatbed: 'flatbed', wheelLift: 'wheel-lift', heavyDuty: 'heavy-duty' };
  const { error } = await supabase.from('towing_company_profiles').update({
    service_area_mi: km2mi(p.radius),
    vehicle_types: p.vehicleTypes.map((v) => vehicleType[v]),
    fleet_size: numberOrNull(p.fleetSize),
    pricing_basis: p.pricingBasis || null,
  }).eq('id', uid);
  return !error;
}

async function saveDemoProfile(p: LiveSignupProfile): Promise<boolean> {
  const uid = getUserId();
  if (!uid) return false;
  if (p.role === 'driver') {
    const declared = !p.inviteToken && p.employmentType === 'company-driver';
    Object.assign(getProfile(uid) ?? {}, {
      employment_type: p.inviteToken ? 'company-driver' : p.employmentType,
      declared_fleet_name: declared ? p.fleetName : null,
      declared_fleet_mc_dot: declared ? p.fleetDot : null,
    });
    return vehicleProblem(vehicleOf(p)) ? true : saveVehicle(vehicleOf(p));
  }
  if (p.role === 'mechanic') {
    Object.assign(db.mechanic_profiles.find((m) => m.id === uid) ?? {}, {
      services: p.services.map((s) => s.toLowerCase()),
      service_radius_km: p.radius,
      mobile_capable: p.mobileCapable,
      years_experience: numberOrNull(p.years),
      offers_towing: p.offersTowing,
      shop_address: p.shopAddress || null,
      shop_lat: p.shopCoord?.latitude ?? null,
      shop_lng: p.shopCoord?.longitude ?? null,
    });
    return true;
  }
  Object.assign(db.towing_company_profiles.find((tc) => tc.id === uid) ?? {}, {
    service_area_km: p.radius,
    vehicle_types: p.vehicleTypes.map((v) => v.toLowerCase()),
    fleet_size: numberOrNull(p.fleetSize),
    pricing_basis: p.pricingBasis || null,
  });
  return true;
}

// ---------- Where to land ----------
const isComplete = (v: VehicleForm | null) => !!v && !vehicleProblem(v);

/** Where the signed-in person should be now, or null when that could not be
 * found out (signed out, or no connection). Joins the fleet of a pending invite
 * first, and reopens a running job. */
export async function resolveEntry(t: (key: string) => string): Promise<Entry | null> {
  if (!supabase) {
    const me = getProfile();
    if (!me) return null;
    await redeemPendingInviteIfAny(t);
    const vehicle = await loadVehicle();
    return entryFor({ roleChosen: true, role: me.role, hasVehicle: isComplete(vehicle), knowsEmployment: true, openJob: null });
  }
  const live = await loadLiveRole();
  const uid = liveUserId();
  if (live.status === 'needsRole') return entryFor({ roleChosen: false });
  if (live.status !== 'ok' || !uid) return null;
  const role = live.role;
  await redeemPendingInviteIfAny(t); // only now: set_initial_role refuses an account that is already in a fleet
  const mine = role === 'driver' ? 'driver_id' : role === 'mechanic' ? 'mechanic_id' : 'towing_company_id';
  const [profile, vehicle, jobs] = await Promise.all([
    supabase.from('profiles').select('employment_type').eq('id', uid).maybeSingle(),
    role === 'driver' ? loadVehicle() : null,
    supabase.from('jobs').select('id, status, related_job_id, lat, lng, created_at').eq(mine, uid)
      .not('status', 'in', '(completed,cancelled,no_mechanic_available)').order('created_at', { ascending: false }),
  ]);
  if (profile.error || jobs.error || (role === 'driver' && !vehicle)) return null;
  // An usta can have several jobs and picks one on the dashboard.
  const job = role === 'mechanic' ? null : jobToResume(jobs.data ?? []);
  const entry = entryFor({ roleChosen: true, role, hasVehicle: isComplete(vehicle), knowsEmployment: profile.data?.employment_type != null, openJob: job });
  if (entry.jobId && job) {
    switchActiveJobTo(job.id);
    if (role === 'towing_company') setPreviewJobId(job.id);
    // The map shows the place help was asked for, marked with its real age.
    else if (job.lat != null && job.lng != null) setDriverPin({ latitude: Number(job.lat), longitude: Number(job.lng) }, 'gps', null, Date.parse(job.created_at));
  }
  return entry;
}

/** First sign-in without a sign-up form (Google): fixes the role, then asks for
 * the rest. Null when the role could not be set. */
export async function startAccount(role: Role, t: (key: string) => string, offersTowing?: boolean): Promise<Entry | null> {
  if (!(await chooseInitialRole(role))) return null;
  if (role !== 'driver') return { routes: [{ name: 'ProfileSetup', params: { role, offersTowing } }], jobId: null };
  return (await resolveEntry(t)) ?? { routes: [{ name: roleHome(role) }], jobId: null };
}

export const resetTo = (navigation: { reset(state: never): void }, entry: Entry) =>
  navigation.reset({ index: entry.routes.length - 1, routes: entry.routes } as never);

import type { Role } from '../navigation/types';

export type PushRoute =
  | 'Home'
  | 'Matching'
  | 'Quote'
  | 'Tracking'
  | 'FleetApproval'
  | 'MechanicJob'
  | 'MechanicTracking'
  | 'MechanicDashboard'
  | 'TowingJob'
  | 'TowingCompanyDashboard';

export function canOpenNotificationJob(expectedUserId: string, currentUserId: string | null, isParticipant: boolean): boolean {
  return expectedUserId === currentUserId && isParticipant;
}

export function pushRouteForJob(role: Role, status: string): PushRoute {
  if (role === 'mechanic') {
    if (status === 'requested' || status === 'completed' || status === 'cancelled' || status === 'no_mechanic_available') return 'MechanicDashboard';
    // MechanicTracking waits for the price decision, then runs the work steps.
    if (['quoted', 'fleet_approval_pending', 'tow_pending_fleet_approval', 'accepted', 'repairing'].includes(status)) return 'MechanicTracking';
    return 'MechanicJob';
  }
  if (role === 'towing_company') {
    return status === 'completed' ? 'TowingCompanyDashboard' : 'TowingJob';
  }

  if (status === 'requested' || status === 'range_proposed') return 'Matching';
  if (status === 'quoted') return 'Quote';
  if (status === 'range_pending_fleet_approval' || status === 'fleet_approval_pending' || status === 'tow_pending_fleet_approval') {
    return 'FleetApproval';
  }
  if (status === 'cancelled' || status === 'completed') return 'Home';
  return 'Tracking';
}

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
    if (status === 'accepted' || status === 'repairing') return 'MechanicTracking';
    if (status === 'range_proposed' || status === 'range_accepted' || status === 'awaiting_tow_for_repair' || status === 'on_site_assessment') {
      return 'MechanicJob';
    }
    return 'MechanicDashboard';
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

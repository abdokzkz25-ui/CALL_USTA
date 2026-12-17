// §1/§7 (docs/callusta-complete-job-workflow.md) — towing_company is a real
// third role now, not a mechanic side-task.
export type Role = 'driver' | 'mechanic' | 'towing_company';

export type RootStackParamList = {
  Welcome: undefined;
  // inviteToken: present when opened via a fleet manager's driver
  // join-link (callusta://join-fleet?token=...) — see App.tsx.
  Auth: { role: Role; inviteToken?: string; offersTowing?: boolean };
  ForgotPassword: { role: Role };
  ResetPassword: undefined;
  RolePicker: undefined;
  // Details a first Google sign-in skipped. vehicleOnly: the driver only has to
  // add their vehicle. edit: opened from Settings.
  ProfileSetup: { role: Role; vehicleOnly?: boolean; edit?: boolean; offersTowing?: boolean };
  Home: undefined;
  Matching: undefined;
  Quote: undefined;
  Tracking: undefined;
  Chat: undefined;
  Payment: undefined;
  Invoice: undefined;
  MechanicDashboard: undefined;
  MechanicJob: undefined;
  MechanicTracking: undefined;
  TowingCompanyDashboard: undefined;
  TowingJob: undefined;
  FleetApproval: undefined;
  EdgeNoMechanic: undefined;
  EdgeDeclined: undefined;
  EdgeFleetDeclined: undefined;
  Settings: { role: Role };
  RepairHistory: undefined;
};

// Screens reachable via the on-device demo menu (§10 SAD — edge cases
// and the mechanic role don't occur naturally while presenting as a
// driver, so the presenter jumps to them directly during the pitch).
export const demoMenuScreens: { route: keyof RootStackParamList; label: string; params?: object }[] = [
  { route: 'Welcome', label: 'Welcome / role select' },
  { route: 'Auth', label: 'Log in · Driver', params: { role: 'driver' } },
  { route: 'Auth', label: 'Log in · Mechanic', params: { role: 'mechanic' } },
  { route: 'Auth', label: 'Log in · Towing Company', params: { role: 'towing_company' } },
  { route: 'ForgotPassword', label: 'Forgot password', params: { role: 'driver' } },
  { route: 'Home', label: 'Driver · Home' },
  { route: 'Matching', label: 'Driver · Matching' },
  { route: 'Quote', label: 'Driver · Quote' },
  { route: 'Tracking', label: 'Driver · Tracking' },
  { route: 'Chat', label: 'Driver · Chat' },
  { route: 'Payment', label: 'Driver · Payment' },
  { route: 'Invoice', label: 'Driver · Invoice & Rate' },
  { route: 'MechanicDashboard', label: 'Mechanic · Dashboard' },
  { route: 'MechanicJob', label: 'Mechanic · Job Request' },
  { route: 'MechanicTracking', label: 'Mechanic · Tracking' },
  { route: 'TowingCompanyDashboard', label: 'Towing Company · Dashboard' },
  { route: 'TowingJob', label: 'Towing Company · Job Request' },
  { route: 'FleetApproval', label: 'Driver · Fleet approval' },
  { route: 'EdgeNoMechanic', label: 'Edge case · No mechanic nearby' },
  { route: 'EdgeDeclined', label: 'Edge case · Mechanic declined' },
  { route: 'EdgeFleetDeclined', label: 'Edge case · Fleet declined quote' },
  { route: 'Settings', label: 'Driver · Settings', params: { role: 'driver' } },
  { route: 'Settings', label: 'Mechanic · Settings', params: { role: 'mechanic' } },
  { route: 'RepairHistory', label: 'Driver · Repair history' },
];

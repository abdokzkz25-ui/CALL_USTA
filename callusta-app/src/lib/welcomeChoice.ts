// Welcome screen choice → which map scene to show and where "Devam et" goes.
// Pure (no RN imports) so scripts/test-welcome-choice.mjs can run it in Node.
//
// The app shows two role tiles. "Usta" then asks what service they give;
// that maps onto the existing account roles: tow-only is a towing_company,
// repair+tow is a mechanic with offers_towing preset on.

export type WelcomeRole = 'driver' | 'usta';
export type UstaService = 'repair' | 'tow' | 'both';
export type WelcomeScene = 'idle' | 'driver' | 'repair' | 'tow' | 'both';

export function sceneFor(role: WelcomeRole | null, service: UstaService | null): WelcomeScene {
  if (role === 'driver') return 'driver';
  if (role === 'usta') return service ?? 'repair';
  return 'idle';
}

export function authTarget(
  role: WelcomeRole | null,
  service: UstaService | null,
): { role: 'driver' | 'mechanic' | 'towing_company'; offersTowing?: boolean } | null {
  if (role === 'driver') return { role: 'driver' };
  if (role !== 'usta' || !service) return null;
  if (service === 'tow') return { role: 'towing_company' };
  return { role: 'mechanic', offersTowing: service === 'both' };
}

const CTA_KEY = { repair: 'welcome.asRepair', tow: 'welcome.asTow', both: 'welcome.asBoth' } as const;

export function ctaRoleKey(
  role: WelcomeRole | null,
  service: UstaService | null,
): 'welcome.asDriver' | 'welcome.asRepair' | 'welcome.asTow' | 'welcome.asBoth' | null {
  if (role === 'driver') return 'welcome.asDriver';
  if (role === 'usta' && service) return CTA_KEY[service];
  return null;
}

import type { Role } from "./profile";

/**
 * Where each role lands after login / on a role mismatch. Fleet accounts are
 * created by staff after a /hesap?tur=filo request (no self-serve signup), so
 * drivers — fleet-linked or not — always belong in the app, not here.
 */
export function roleHome(role: Role): string {
  switch (role) {
    case "fleet_manager":
      return "/fleet";
    case "driver":
      return "/no-access";
    case "support_agent":
    case "admin":
      // The support portal (ticket queue + lookup) was pulled out of this
      // repo to become its own app/line later — archived, not deleted, at
      // /archive/callusta-backoffice-support-portal. Until that app exists,
      // these roles have no home here.
      return "/no-access";
    default:
      // mechanic has no business in the back office — they live in the
      // Expo app. Land them somewhere that says so, not a 404.
      return "/no-access";
  }
}

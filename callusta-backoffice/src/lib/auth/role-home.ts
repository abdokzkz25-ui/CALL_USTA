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
      return "/driver";
    case "mechanic":
      return "/mechanic";
    case "towing_company":
      return "/towing";
    case "support_agent":
    case "admin":
      return "/admin/applications";
    default:
      return "/no-access";
  }
}

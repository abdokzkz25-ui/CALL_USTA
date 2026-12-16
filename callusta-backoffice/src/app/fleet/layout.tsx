import { requireRole } from "@/lib/auth/require-role";
import { getFleetInfo } from "@/lib/data/fleet";
import { AppHeader } from "@/components/ui";
import { getLang } from "../get-lang";
import { FLEET_DICT } from "./fleet-i18n";

export default async function FleetLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole("fleet_manager", "admin");
  const fleet = profile.fleet_id ? await getFleetInfo(profile.fleet_id) : null;
  const lang = await getLang();

  return (
    <div lang={lang} className="min-h-screen">
      <AppHeader title={fleet?.name ?? FLEET_DICT[lang].panelTitle} user={profile.full_name ?? profile.email} lang={lang} next="/fleet" />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

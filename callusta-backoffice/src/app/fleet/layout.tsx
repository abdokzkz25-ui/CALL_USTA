import { requireRole } from "@/lib/auth/require-role";
import { db } from "@/lib/demo/db";
import { AppHeader } from "@/components/ui";

export default async function FleetLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole("fleet_manager", "admin");
  const fleet = db.fleets.find((f) => f.id === profile.fleet_id);

  return (
    <div className="min-h-screen">
      <AppHeader title={fleet?.name ?? "Filo Paneli"} user={profile.full_name ?? profile.email} />
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

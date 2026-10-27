import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth/profile";
import { roleHome } from "@/lib/auth/role-home";
import { AppHeader } from "@/components/ui";

// Only a fresh, fleet-less driver account belongs here (see role-home.ts's
// comment on why "driver" is ambiguous between an independent driver and
// someone mid self-serve fleet signup). Anyone else — already a fleet
// manager, already a fleet-linked driver, mechanic, support/admin — gets
// sent to their real home instead of seeing this form.
export default async function CreateFleetLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (profile.role !== "driver" || profile.fleet_id) {
    redirect(roleHome(profile.role, profile.fleet_id));
  }

  return (
    <div className="min-h-screen">
      <AppHeader title="Filo kurulumu" user={profile.email} />
      <main className="mx-auto max-w-xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}

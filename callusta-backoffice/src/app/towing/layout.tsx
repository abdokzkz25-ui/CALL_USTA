import { AppHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth/require-role";
import { getLang } from "@/app/get-lang";
export default async function TowingLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole("towing_company"); const lang = await getLang();
  return <div lang={lang} className="min-h-screen bg-paper"><AppHeader title={lang === "tr" ? "Çekici şirketi" : "Towing company"} user={profile.full_name ?? profile.email} lang={lang} next="/towing" /><main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main></div>;
}

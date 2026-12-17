import { AppHeader } from "@/components/ui";
import { requireRole } from "@/lib/auth/require-role";
import { getLang } from "@/app/get-lang";
import Link from "next/link";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireRole("admin", "support_agent");
  const lang = await getLang();

  return (
    <div lang={lang} className="min-h-screen bg-paper">
      <AppHeader
        title={lang === "tr" ? "Yönetim" : "Admin"}
        user={profile.full_name ?? profile.email}
        lang={lang}
        next="/admin/applications"
      />
      <nav aria-label={lang === "tr" ? "Yönetim sayfaları" : "Admin pages"} className="border-b border-panel-line bg-white">
        <div className="mx-auto flex max-w-7xl gap-5 px-4 sm:px-6">
          <Link className="py-3 text-sm font-semibold text-muted hover:text-ink" href="/admin/applications">{lang === "tr" ? "Filo başvuruları" : "Fleet applications"}</Link>
          {profile.role === "admin" && <Link className="py-3 text-sm font-semibold text-muted hover:text-ink" href="/admin/users">{lang === "tr" ? "Kullanıcılar" : "Users"}</Link>}
        </div>
      </nav>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}

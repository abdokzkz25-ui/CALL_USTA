import Link from "next/link";
import { getLang } from "@/app/get-lang";
import { getProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { removeUser, updateUser } from "./actions";

type UserRow = {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  account_status: "active" | "suspended";
  anonymized_at: string | null;
  fleet_id: string | null;
  created_at: string;
};

const roleValues = ["driver", "mechanic", "towing_company", "fleet_manager", "support_agent", "admin"];
const roleName = (role: string, tr: boolean) => ({
  driver: tr ? "Sürücü" : "Driver",
  mechanic: tr ? "Usta" : "Mechanic",
  towing_company: tr ? "Çekici firması" : "Towing company",
  fleet_manager: tr ? "Filo yöneticisi" : "Fleet manager",
  support_agent: tr ? "Destek" : "Support",
  admin: tr ? "Yönetici" : "Admin",
}[role] ?? role);

export default async function UsersPage({ searchParams }: {
  searchParams: Promise<{ q?: string; role?: string; status?: string; page?: string; result?: string }>;
}) {
  const lang = await getLang();
  const tr = lang === "tr";
  const actor = await getProfile();
  if (!actor || actor.role !== "admin") return <p role="alert" className="rounded-xl bg-white p-5">{tr ? "Bu sayfaya yalnızca yöneticiler erişebilir." : "Only admins can access this page."}</p>;
  const params = await searchParams;
  const query = (params.q ?? "").trim().slice(0, 100);
  const selectedRole = roleValues.includes(params.role ?? "") ? params.role! : "";
  const selectedStatus = params.status === "active" || params.status === "suspended" ? params.status : "";
  const page = Math.max(1, Math.min(10000, Number.parseInt(params.page ?? "1", 10) || 1));
  const perPage = 25;
  let rows: UserRow[] = [];
  let total = 0;
  let unavailable = !isSupabaseConfigured();

  if (!unavailable) {
    const supabase = await createClient();
    let request = supabase.from("profiles").select("id,email,full_name,role,account_status,anonymized_at,fleet_id,created_at", { count: "exact" });
    if (query) {
      const safeQuery = query.replace(/[^\p{L}\p{N}@._+\-\s]/gu, " ");
      request = request.or(`email.ilike.%${safeQuery}%,full_name.ilike.%${safeQuery}%`);
    }
    if (selectedRole) request = request.eq("role", selectedRole);
    if (selectedStatus) request = request.eq("account_status", selectedStatus);
    const { data, count, error } = await request.order("created_at", { ascending: false }).range((page - 1) * perPage, page * perPage - 1);
    if (error) {
      console.error("admin user list failed", error.code);
      unavailable = true;
    } else {
      rows = (data ?? []) as UserRow[];
      total = count ?? 0;
    }
  }

  const resultCopy: Record<string, string> = tr ? {
    saved: "Kullanıcı değişiklikleri kaydedildi.",
    invalid: "Bilgiler geçersiz. Rol, durum ve gerekçeyi kontrol edin.",
    failed: "Değişiklik kaydedilemedi.",
    "last-admin": "Son etkin yöneticinin rolü veya erişimi değiştirilemez.",
    unavailable: "Kullanıcı listesi şu anda kullanılamıyor.",
    anonymized: "Erişim kapatıldı ve iş geçmişi korunarak hesap bilgileri anonimleştirildi.",
    deleted: "Bağlı iş kaydı olmayan hesap kalıcı olarak silindi.",
    confirmation: "Onay için kullanıcının mevcut e-posta adresini aynen yazın.",
    "auth-admin-unavailable": "Auth yönetimi yapılandırılmamış. Sunucu hizmet anahtarını ekleyin.",
    "auth-lock-failed": "Profil anonimleştirildi ve erişimi kapatıldı; Auth oturumu kilitlenemedi. Hizmet anahtarını ve Auth bağlantısını kontrol edin.",
    "delete-failed": "Auth hesabı silinemedi. Denetim kaydı oluşturuldu.",
  } : {
    saved: "User changes saved.",
    invalid: "Invalid details. Check the role, status, and reason.",
    failed: "The change could not be saved.",
    "last-admin": "The last active admin cannot be demoted or suspended.",
    unavailable: "The user directory is currently unavailable.",
    anonymized: "Access was removed and the profile was anonymized while business history was retained.",
    deleted: "The account had no linked business records and was permanently deleted.",
    confirmation: "Type the user's current email address exactly to confirm.",
    "auth-admin-unavailable": "Auth Admin is not configured. Add the server service key.",
    "auth-lock-failed": "The profile was anonymized and suspended, but the Auth session could not be locked. Check the service key and Auth connection.",
    "delete-failed": "The Auth account could not be deleted. An audit record was written.",
  };
  const qs = new URLSearchParams();
  if (query) qs.set("q", query);
  if (selectedRole) qs.set("role", selectedRole);
  if (selectedStatus) qs.set("status", selectedStatus);
  const baseQuery = qs.toString();
  const pageHref = (number: number) => `/admin/users?${baseQuery ? `${baseQuery}&` : ""}page=${number}`;

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-accent-dark">{tr ? "Yönetim" : "Administration"}</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight">{tr ? "Kullanıcılar" : "Users"}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted">{tr ? "Hesapları arayın, rollerini görün ve erişimi yönetin. Değişiklikler denetim kaydına yazılır." : "Search accounts, review their roles, and manage access. Changes are written to the audit log."}</p>
        </div>
        <span className="rounded-full bg-accent/10 px-3 py-1.5 text-sm font-bold text-accent-dark">{total} {tr ? "hesap" : "accounts"}</span>
      </div>

      {params.result && resultCopy[params.result] && <p role="status" className="mb-5 rounded-xl border border-panel-line bg-white px-4 py-3 text-sm">{resultCopy[params.result]}</p>}
      {unavailable ? <div role="alert" className="rounded-2xl border border-panel-line bg-white p-6 text-sm text-muted">{tr ? "Supabase bağlı değil veya kullanıcılar okunamadı. Veritabanı geçişinin uygulandığını kontrol edin." : "Supabase is not configured or users could not be loaded. Check that the database migration has been applied."}</div> : <>
        <form method="get" className="mb-5 grid gap-3 rounded-2xl border border-panel-line bg-white p-4 sm:grid-cols-[minmax(0,1fr)_12rem_11rem_auto]">
          <label className="sr-only" htmlFor="user-search">{tr ? "E-posta veya isim ara" : "Search email or name"}</label>
          <input id="user-search" name="q" defaultValue={query} maxLength={100} placeholder={tr ? "E-posta veya isim ara" : "Search email or name"} className="min-h-11 rounded-lg border border-panel-line px-3 text-sm" />
          <label className="sr-only" htmlFor="user-role">{tr ? "Role göre filtrele" : "Filter by role"}</label>
          <select id="user-role" name="role" defaultValue={selectedRole} className="min-h-11 rounded-lg border border-panel-line px-3 text-sm">
            <option value="">{tr ? "Tüm roller" : "All roles"}</option>{roleValues.map((role) => <option key={role} value={role}>{roleName(role, tr)}</option>)}
          </select>
          <label className="sr-only" htmlFor="user-status">{tr ? "Duruma göre filtrele" : "Filter by status"}</label>
          <select id="user-status" name="status" defaultValue={selectedStatus} className="min-h-11 rounded-lg border border-panel-line px-3 text-sm">
            <option value="">{tr ? "Tüm durumlar" : "All statuses"}</option><option value="active">{tr ? "Etkin" : "Active"}</option><option value="suspended">{tr ? "Askıya alınmış" : "Suspended"}</option>
          </select>
          <button className="min-h-11 rounded-lg bg-accent px-4 font-bold text-white hover:bg-accent-dark" type="submit">{tr ? "Ara" : "Search"}</button>
        </form>

        {rows.length === 0 ? <div className="rounded-2xl border border-panel-line bg-white p-8 text-center"><h2 className="text-lg font-bold">{tr ? "Kullanıcı bulunamadı" : "No users found"}</h2></div> : <>
          <ul className="grid gap-4">
            {rows.map((user) => <li key={user.id} className="rounded-2xl border border-panel-line bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0"><h2 className="break-words text-lg font-extrabold">{user.full_name || (tr ? "İsim belirtilmemiş" : "Name not provided")}</h2><p className="mt-1 break-all text-sm text-muted">{user.email || "—"}</p><p className="mt-1 text-xs text-muted">{tr ? "Oluşturuldu" : "Created"}: {new Intl.DateTimeFormat(tr ? "tr-TR" : "en-GB", { dateStyle: "medium", timeZone: "Europe/Istanbul" }).format(new Date(user.created_at))}{user.fleet_id ? ` · ${tr ? "Filo hesabı bağlı" : "Fleet linked"}` : ""}</p></div>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${user.anonymized_at ? "bg-slate-100 text-slate-700" : user.account_status === "active" ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-800"}`}>{user.anonymized_at ? (tr ? "Anonimleştirilmiş" : "Anonymized") : user.account_status === "active" ? (tr ? "Etkin" : "Active") : (tr ? "Askıya alınmış" : "Suspended")}</span>
              </div>
              {user.id === actor.id ? <p className="mt-4 text-sm text-muted">{tr ? "Kendi rolünüzü veya erişiminizi bu sayfadan değiştiremezsiniz." : "You cannot change your own role or access here."}</p> : <>
              {!user.anonymized_at ? <form action={updateUser} className="mt-4 grid gap-3 border-t border-panel-line pt-4 sm:grid-cols-[1fr_1fr_minmax(12rem,2fr)_auto] sm:items-end">
                <input type="hidden" name="target_id" value={user.id} />
                <label className="grid gap-1 text-xs font-semibold text-muted">{tr ? "Rol" : "Role"}<select name="role" defaultValue={user.role} className="min-h-11 rounded-lg border border-panel-line px-3 text-sm text-ink">{roleValues.map((role) => <option key={role} value={role}>{roleName(role, tr)}</option>)}</select></label>
                <label className="grid gap-1 text-xs font-semibold text-muted">{tr ? "Erişim" : "Access"}<select name="account_status" defaultValue={user.account_status} className="min-h-11 rounded-lg border border-panel-line px-3 text-sm text-ink"><option value="active">{tr ? "Etkin" : "Active"}</option><option value="suspended">{tr ? "Askıya al" : "Suspend"}</option></select></label>
                <label className="grid gap-1 text-xs font-semibold text-muted">{tr ? "Gerekçe (zorunlu)" : "Reason (required)"}<input name="reason" required maxLength={500} className="min-h-11 rounded-lg border border-panel-line px-3 text-sm text-ink" placeholder={tr ? "Değişiklik gerekçesi" : "Why are you making this change?"} /></label>
                <button className="min-h-11 rounded-lg border border-line px-4 font-bold text-ink hover:bg-panel" type="submit">{tr ? "Kaydet" : "Save"}</button>
              </form> : <p className="mt-4 border-t border-panel-line pt-4 text-sm text-muted">{tr ? "Bu hesap anonimleştirildi; erişim kapalıdır ve bu durum geri alınamaz." : "This account was anonymized. Access is disabled and this cannot be reversed."}</p>}
              <details className="mt-4 rounded-xl border border-red-200 bg-red-50/40 p-4">
                <summary className="cursor-pointer font-bold text-red-800">{tr ? "Hesabı kaldır" : "Remove account"}</summary>
                <p className="mt-2 max-w-3xl text-sm text-muted">{tr ? "Bağlı iş geçmişi varsa giriş engellenir ve kişisel profil bilgileri anonimleştirilir. Bağlı iş kaydı yoksa Auth hesabı kalıcı olarak silinir. Her iki işlem de denetlenir." : "If business history is linked, sign-in is blocked and profile details are anonymized. If no business records are linked, the Auth account is permanently deleted. Both actions are audited."}</p>
                <form action={removeUser} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_minmax(12rem,2fr)_auto] sm:items-end">
                  <input type="hidden" name="target_id" value={user.id} />
                  <label className="grid gap-1 text-xs font-semibold text-muted">{tr ? "Onay için e-posta" : "Email confirmation"}<input name="confirmation" required autoComplete="off" className="min-h-11 rounded-lg border border-panel-line bg-white px-3 text-sm text-ink" placeholder={user.email || "REMOVE"} /></label>
                  <label className="grid gap-1 text-xs font-semibold text-muted">{tr ? "Gerekçe" : "Reason"}<input name="reason" required maxLength={500} className="min-h-11 rounded-lg border border-panel-line bg-white px-3 text-sm text-ink" placeholder={tr ? "Hesap kaldırma nedeni" : "Reason for removal"} /></label>
                  <span className="text-xs text-muted">{tr ? "Bu işlem geri alınamaz; kendinizi kaldıramazsınız." : "This cannot be undone; you cannot remove yourself."}</span>
                  <button className="min-h-11 rounded-lg bg-red-700 px-4 font-bold text-white hover:bg-red-800" type="submit">{tr ? "Hesabı kaldır" : "Remove account"}</button>
                </form>
              </details>
              </>}
            </li>)}
          </ul>
          <div className="mt-5 flex items-center justify-between text-sm"><span className="text-muted">{tr ? `Sayfa ${page} / ${Math.max(1, Math.ceil(total / perPage))}` : `Page ${page} of ${Math.max(1, Math.ceil(total / perPage))}`}</span><div className="flex gap-2">{page > 1 && <Link className="rounded-lg border border-panel-line bg-white px-3 py-2 font-semibold" href={pageHref(page - 1)}>{tr ? "Önceki" : "Previous"}</Link>}{page * perPage < total && <Link className="rounded-lg border border-panel-line bg-white px-3 py-2 font-semibold" href={pageHref(page + 1)}>{tr ? "Sonraki" : "Next"}</Link>}</div></div>
        </>}
      </>}
      <p className="mt-6 text-xs text-muted">{tr ? "Hesap kaldırma, kayıtları kontrol eder: bağlı iş geçmişi korunup anonimleştirilir; yalnızca bağlantısız hesaplar kalıcı silinir." : "Account removal checks linked records: business history is retained with an anonymized profile; only unlinked accounts are permanently deleted."} <Link className="font-semibold underline" href="/admin/applications">{tr ? "Filo başvurularına dön" : "Return to fleet applications"}</Link></p>
    </section>
  );
}

import { requireRole } from "@/lib/auth/require-role";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getLang } from "@/app/get-lang";

type Job = { id: string; status: string; category: string | null; description: string | null; created_at: string; request_type?: string | null };
const active = ["mechanic_en_route", "on_site_assessment", "quoted", "accepted", "repairing", "fleet_approval_pending"];
export default async function MechanicPage() {
  const profile = await requireRole("mechanic");
  const lang = await getLang(); const tr = lang === "tr";
  let pool: Job[] = []; let current: Job[] = [];
  let paidPayments: { job_id: string }[] = [];
  let quoteJobs = new Set<string>();
  let dataUnavailable = false;

  if (isSupabaseConfigured()) {
    const db = await createClient();
    const [poolRes, activeRes, earningsRes, ownQuotesRes] = await Promise.all([
      db.from("jobs").select("id,status,category,description,created_at,request_type").eq("status", "requested").is("mechanic_id", null).order("created_at", { ascending: false }).limit(30),
      db.from("jobs").select("id,status,category,description,created_at,request_type").eq("mechanic_id", profile.id).in("status", active).order("created_at", { ascending: false }),
      db.from("payments").select("status,job_id").eq("status", "paid").order("created_at", { ascending: false }).limit(50),
      db.from("quotes").select("job_id,status,total").eq("mechanic_id", profile.id).order("created_at", { ascending: false }).limit(30),
    ]);
    dataUnavailable = Boolean(poolRes.error || activeRes.error || earningsRes.error || ownQuotesRes.error);
    pool = (poolRes.data ?? []) as Job[]; current = (activeRes.data ?? []) as Job[];
    paidPayments = (earningsRes.data ?? []) as { job_id: string }[];
    quoteJobs = new Set((ownQuotesRes.data ?? []).map((quote) => quote.job_id));
  }

  const status: Record<string,string> = tr ? { mechanic_en_route:"Yolda",on_site_assessment:"İnceleme",quoted:"Teklif gönderildi",accepted:"Onaylandı",repairing:"Onarım sürüyor",fleet_approval_pending:"Filo onayı bekleniyor" } : { mechanic_en_route:"En route",on_site_assessment:"Assessment",quoted:"Quote sent",accepted:"Approved",repairing:"Repairing",fleet_approval_pending:"Fleet approval pending" };
  const renderJobList = (jobs: Job[], available = false) => jobs.length ? <ul className="divide-y divide-line">{jobs.map((job) => <li key={job.id} className="py-4"><div className="flex flex-wrap items-center justify-between gap-3"><strong>{job.category ?? (tr ? "Yardım işi" : "Roadside job")}</strong><span className="text-xs text-muted">{available ? (tr ? "Yeni talep" : "New request") : status[job.status] ?? job.status}</span></div><p className="mt-1 text-sm text-muted">{job.description || (tr ? "Açıklama yok" : "No description")}</p><p className="mt-1 text-xs text-muted">{new Date(job.created_at).toLocaleString(tr ? "tr-TR" : "en-GB")}</p><p className="mt-2 text-xs text-muted">{tr ? "İş ayrıntısı, teklif ve durum güncellemesi için mobil uygulamayı açın." : "Open the mobile app for job details, quote submission, and status updates."}</p></li>)}</ul> : <p className="text-sm text-muted">{available ? (tr ? "Şu an açık iş yok." : "No open jobs right now.") : (tr ? "Aktif işiniz yok." : "No active jobs.")}</p>;
  return <div className="space-y-6"><header><p className="text-sm font-semibold uppercase tracking-wide text-muted">{tr ? "Usta paneli" : "Mechanic workspace"}</p><h1 className="mt-1 text-3xl font-bold">{tr ? "İşlerinize genel bakış" : "Your work at a glance"}</h1></header>{dataUnavailable && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{tr ? "Panel bilgileri yüklenemedi. Lütfen daha sonra tekrar deneyin." : "Dashboard data could not be loaded. Please try again later."}</p>}<aside className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><strong>{tr ? "Sahada çalışıyor musunuz?" : "Working on site?"}</strong>{" "}{tr ? "İş alma, teklif gönderme, navigasyon ve konum paylaşımı mobil uygulamada kullanılabilir." : "Claiming jobs, submitting quotes, navigation, and location sharing are available in the mobile app."} <a className="font-bold underline" href="callusta://">{tr ? "Uygulamayı aç" : "Open app"}</a></aside><div className="grid gap-5 lg:grid-cols-2"><section className="rounded-2xl border border-line bg-white p-5"><h2 className="mb-2 text-lg font-bold">{tr ? `Uygun işler (${pool.length})` : `Available work (${pool.length})`}</h2>{renderJobList(pool, true)}</section><section className="rounded-2xl border border-line bg-white p-5"><h2 className="mb-2 text-lg font-bold">{tr ? `Mevcut işler (${current.length})` : `Current jobs (${current.length})`}</h2>{renderJobList(current)}</section><section className="rounded-2xl border border-line bg-white p-5"><h2 className="mb-2 text-lg font-bold">{tr ? "Kazanç özeti" : "Earnings summary"}</h2><p className="text-2xl font-bold">{tr ? "Henüz hesaplanmıyor" : "Not available yet"}</p><p className="mt-1 text-sm text-muted">{tr ? `Tamamlanmış ödeme kaydı: ${paidPayments.length}. Sağlayıcı kazancı ayrı kaydedilmiyor.` : `${paidPayments.length} paid payment records. Provider payouts are not recorded separately yet.`}</p></section><section className="rounded-2xl border border-line bg-white p-5"><h2 className="mb-2 text-lg font-bold">{tr ? "Teklif geçmişi" : "Quote history"}</h2><p className="text-sm text-muted">{tr ? `${quoteJobs.size} iş için teklif gönderdiniz. Yeni teklifleri mobil uygulamadan gönderin.` : `You have quoted ${quoteJobs.size} jobs. Submit new quotes in the mobile app.`}</p></section></div></div>;
}

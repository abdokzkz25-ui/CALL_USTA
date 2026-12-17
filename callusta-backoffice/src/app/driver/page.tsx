import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { requireRole } from "@/lib/auth/require-role";
import { getLang } from "@/app/get-lang";

type Job = {
  id: string;
  status: string;
  category: string | null;
  description: string | null;
  created_at: string;
};
type Vehicle = { id: string; make: string | null; model: string | null; year: number | null; plate: string | null };
type Quote = { id: string; job_id: string; total: number; status: string; created_at: string };
type Payment = { id: string; job_id: string; amount: number; status: string; method: string; created_at: string };

const ACTIVE = new Set(["requested", "no_mechanic_available", "mechanic_en_route", "on_site_assessment", "quoted", "fleet_approval_pending", "accepted", "repairing"]);
const trStatus: Record<string, string> = {
  requested: "Talep alındı", no_mechanic_available: "Usta aranıyor", mechanic_en_route: "Usta yolda",
  on_site_assessment: "İnceleme", quoted: "Teklif hazır", fleet_approval_pending: "Filo onayı bekleniyor",
  accepted: "Onaylandı", repairing: "Onarım sürüyor", completed: "Tamamlandı", cancelled: "İptal edildi",
};
const enStatus: Record<string, string> = {
  requested: "Request received", no_mechanic_available: "Finding a mechanic", mechanic_en_route: "Mechanic on the way",
  on_site_assessment: "Assessment", quoted: "Quote ready", fleet_approval_pending: "Fleet approval pending",
  accepted: "Approved", repairing: "Repair in progress", completed: "Completed", cancelled: "Cancelled",
};
const categoryName: Record<string, string> = {
  electrical: "Electrical / Elektrik", engine: "Engine / Motor", brakes: "Brakes / Fren",
  tire: "Tire / Lastik", diesel: "Diesel / Dizel", transmission: "Transmission / Şanzıman",
  trailer: "Trailer / Dorse", reefer: "Reefer / Soğutucu",
};

function money(value: number, lang: string) {
  return new Intl.NumberFormat(lang === "tr" ? "tr-TR" : "en-GB", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(value);
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return <section className="rounded-2xl border border-line bg-white p-5 shadow-sm"><h2 className="mb-4 text-lg font-bold">{title}</h2>{children}</section>;
}

export default async function DriverPage() {
  const profile = await requireRole("driver");
  const lang = await getLang();
  const tr = lang === "tr";
  let jobs: Job[] = [];
  let vehicles: Vehicle[] = [];
  let quotes: Quote[] = [];
  let payments: Payment[] = [];
  let dataUnavailable = false;

  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    const [jobsResult, vehiclesResult] = await Promise.all([
      supabase.from("jobs").select("id, status, category, description, created_at").eq("driver_id", profile.id).order("created_at", { ascending: false }).limit(50),
      supabase.from("vehicles").select("id, make, model, year, plate").eq("driver_id", profile.id).order("created_at", { ascending: false }),
    ]);
    dataUnavailable = Boolean(jobsResult.error || vehiclesResult.error);
    jobs = (jobsResult.data ?? []) as Job[];
    vehicles = (vehiclesResult.data ?? []) as Vehicle[];
    const jobIds = jobs.map((job) => job.id);
    if (jobIds.length) {
      const [quotesResult, paymentsResult] = await Promise.all([
        supabase.from("quotes").select("id, job_id, total, status, created_at").in("job_id", jobIds).order("created_at", { ascending: false }),
        supabase.from("payments").select("id, job_id, amount, status, method, created_at").in("job_id", jobIds).order("created_at", { ascending: false }),
      ]);
      dataUnavailable ||= Boolean(quotesResult.error || paymentsResult.error);
      quotes = (quotesResult.data ?? []) as Quote[];
      payments = (paymentsResult.data ?? []) as Payment[];
    }
  }

  const activeJob = jobs.find((job) => ACTIVE.has(job.status));
  const pendingQuotes = quotes.filter((quote) => quote.status === "pending");
  const history = jobs.filter((job) => job.status === "completed" || job.status === "cancelled");
  const status = tr ? trStatus : enStatus;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-sm font-semibold uppercase tracking-wide text-muted">{tr ? "Sürücü paneli" : "Driver dashboard"}</p><h1 className="mt-1 text-3xl font-bold">{tr ? "Yolculuğunuzun özeti" : "Your road, at a glance"}</h1></div>
        <a className="inline-flex items-center justify-center rounded-xl bg-accent px-5 py-3 font-semibold text-white transition hover:bg-accent-dark" href="callusta://" aria-label={tr ? "Acil yardım için Call Usta mobil uygulamasını aç" : "Open Call Usta mobile app for urgent roadside help"}>{tr ? "Acil yardım · Uygulamayı aç" : "Urgent help · Open the app"}</a>
      </header>

      {dataUnavailable && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{tr ? "Panel bilgileri yüklenemedi. Lütfen daha sonra tekrar deneyin." : "Dashboard data could not be loaded. Please try again later."}</p>}

      <aside className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
        <strong>{tr ? "Yolda mısınız?" : "On the roadside?"}</strong>{" "}{tr ? "Acil yardım talebi, kamera ve canlı konum paylaşımı için Call Usta mobil uygulamasını kullanın." : "Use the Call Usta mobile app to request urgent help, take photos, and share your live location."}
      </aside>

      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={tr ? "Aktif iş" : "Active job"}>
          {activeJob ? <div className="space-y-3"><div className="flex items-center justify-between gap-3"><span className="font-semibold">{categoryName[activeJob.category ?? ""] ?? (activeJob.category ?? (tr ? "Yardım talebi" : "Roadside request"))}</span><span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-800">{status[activeJob.status] ?? activeJob.status}</span></div><p className="text-sm text-muted">{activeJob.description || (tr ? "Açıklama eklenmedi." : "No description provided.")}</p><p className="text-xs text-muted">{new Date(activeJob.created_at).toLocaleString(tr ? "tr-TR" : "en-GB")}</p></div> : <p className="text-sm text-muted">{tr ? "Aktif işiniz yok. Acil yardım gerektiğinde mobil uygulamadan talep oluşturabilirsiniz." : "No active job. When you need urgent help, start a request in the mobile app."}</p>}
        </Panel>

        <Panel title={tr ? `İncelenecek teklifler (${pendingQuotes.length})` : `Quotes to review (${pendingQuotes.length})`}>
          {pendingQuotes.length ? <ul className="divide-y divide-line">{pendingQuotes.map((quote) => <li key={quote.id} className="flex items-center justify-between gap-3 py-3"><div><p className="font-semibold">{money(Number(quote.total), lang)}</p><p className="text-xs text-muted">{tr ? "İş" : "Job"} · {quote.job_id.slice(0, 8)}</p></div><span className="text-sm text-muted">{tr ? "Onay için uygulamayı açın" : "Open the app to respond"}</span></li>)}</ul> : <p className="text-sm text-muted">{tr ? "İncelenecek teklif yok." : "No quotes waiting for your review."}</p>}
        </Panel>

        <Panel title={tr ? `Araçlarım (${vehicles.length})` : `My vehicles (${vehicles.length})`}>
          {vehicles.length ? <ul className="divide-y divide-line">{vehicles.map((vehicle) => <li key={vehicle.id} className="flex items-center justify-between gap-3 py-3"><span className="font-semibold">{[vehicle.year, vehicle.make, vehicle.model].filter(Boolean).join(" ") || (tr ? "Araç" : "Vehicle")}</span><span className="rounded-lg bg-panel px-3 py-1 text-sm">{vehicle.plate || (tr ? "Plaka eklenmemiş" : "No plate")}</span></li>)}</ul> : <p className="text-sm text-muted">{tr ? "Henüz kayıtlı aracınız yok. Aracınızı mobil uygulamadan ekleyebilirsiniz." : "No vehicles yet. Add a vehicle in the mobile app."}</p>}
        </Panel>

        <Panel title={tr ? `Onarım geçmişi (${history.length})` : `Repair history (${history.length})`}>
          {history.length ? <ul className="divide-y divide-line">{history.slice(0, 8).map((job) => <li key={job.id} className="flex items-center justify-between gap-3 py-3"><div><p className="font-semibold">{categoryName[job.category ?? ""] ?? (job.category ?? (tr ? "Yardım talebi" : "Roadside request"))}</p><p className="text-xs text-muted">{new Date(job.created_at).toLocaleDateString(tr ? "tr-TR" : "en-GB")}</p></div><span className="text-sm text-muted">{status[job.status] ?? job.status}</span></li>)}</ul> : <p className="text-sm text-muted">{tr ? "Tamamlanan işleriniz burada görünecek." : "Completed jobs will appear here."}</p>}
        </Panel>

        <Panel title={tr ? `Ödeme ve faturalar (${payments.length})` : `Payments and invoices (${payments.length})`}>
          {payments.length ? <ul className="divide-y divide-line">{payments.slice(0, 8).map((payment) => <li key={payment.id} className="flex items-center justify-between gap-3 py-3"><div><p className="font-semibold">{money(Number(payment.amount), lang)}</p><p className="text-xs text-muted">{new Date(payment.created_at).toLocaleDateString(tr ? "tr-TR" : "en-GB")} · {payment.method}</p></div><span className="text-sm text-muted">{payment.status}</span></li>)}</ul> : <p className="text-sm text-muted">{tr ? "Ödeme kaydı yok. Kart ödemesi uygulamada alınmıyor; servis ve çekici ücretlerini sağlayıcıya doğrudan ödersiniz." : "No payment records yet. Card payments are not taken in the app; pay service and tow fees directly to the provider."}</p>}
          {profile.fleet_id ? <p className="mt-3 text-xs text-muted">{tr ? "Filo faturaları, filo yöneticinizin panelinde bulunur." : "Fleet invoices are available in your fleet manager’s dashboard."}</p> : null}
        </Panel>
      </div>
    </div>
  );
}

import Link from "next/link";
import { db, type JobRow } from "@/lib/demo/db";
import { getProfile } from "@/lib/auth/profile";
import { approveFleetJob, declineFleetJob, generateFleetInvite } from "./actions";
import EscalationAlert from "./EscalationAlert";
import FleetLive, { type TruckView } from "./FleetLive";
import { formatTRY } from "@/lib/money";

// Display labels for the stored codes — copied from callusta-app's
// src/i18n/tr.ts (`category`, `issue`); keep the two in sync.
const CATEGORY_TR: Record<string, string> = {
  diesel: "Yakıt / Dizel", tire: "Lastik", brakes: "Fren", electrical: "Elektrik",
  engine: "Motor", transmission: "Şanzıman", trailer: "Dorse", reefer: "Frigo",
};
const ISSUE_TR: Record<string, Record<string, string>> = {
  electrical: { wontStart: "Çalışmıyor / akü bitik", alternator: "Alternatör şarj etmiyor", fuse: "Sigorta attı", wiring: "Kablo kısa devre / tesisat hasarı", dashLights: "Gösterge ışıkları yanıp sönüyor", lights: "Far veya park lambası yanmıyor" },
  engine: { wontStart: "Çalışmıyor", overheating: "Hararet yapıyor", lossOfPower: "Güç kaybı", checkEngine: "Motor arıza lambası / hata kodu", smoke: "Aşırı duman", oilLeak: "Yağ kaçağı" },
  brakes: { airLeak: "Hava kaçağı (tıslama sesi)", warningLight: "Uyarı lambası / düşük hava basıncı", padsWorn: "Balatalar bitmiş", dragging: "Fren sürtüyor veya kilitliyor" },
  tire: { blowout: "Lastik patladı", flat: "Lastik indi / yavaş hava kaçırıyor", valveStem: "Sibop kaçağı", unevenWear: "Düzensiz aşınma" },
  diesel: { fuelGelling: "Mazot dondu (soğuk hava)", cloggedFilter: "Yakıt filtresi tıkalı", defFault: "AdBlue sistemi arızası", injector: "Enjektör sorunu" },
  transmission: { wontShift: "Vites geçmiyor / viteste kaldı", slipping: "Kaçırıyor", clutch: "Debriyaj sorunu", grinding: "Vites geçerken ses yapıyor" },
  trailer: { landingGear: "Dorse ayağı sıkıştı", lights: "Dorse lambaları yanmıyor", doorSeal: "Kapı / conta hasarı", coupling: "Beşinci teker / bağlantı sorunu" },
  reefer: { notCooling: "Soğutmuyor", wontStart: "Çalışmıyor", alarmCode: "Alarm kodu", compressor: "Kompresör sorunu" },
};
// Job statuses (callusta-app jobsRepository.ts JobStatus) → Turkish badge.
const STATUS_TR: Record<string, string> = {
  requested: "Usta aranıyor", no_mechanic_available: "Usta bulunamadı", range_proposed: "Fiyat aralığı verildi",
  range_pending_fleet_approval: "Aralık onayınızda", range_accepted: "Aralık onaylandı", awaiting_tow_for_repair: "Çekici bekleniyor",
  mechanic_en_route: "Usta yolda", on_site_assessment: "Usta inceliyor", quoted: "Teklif verildi",
  fleet_approval_pending: "Kesin fiyat onayınızda", tow_pending_fleet_approval: "Çekici fiyatı onayınızda",
  accepted: "Onaylandı", repairing: "Tamir ediliyor", completed: "Tamamlandı", cancelled: "İptal",
};
const INVOICE_STATUS_TR: Record<string, string> = { paid: "ödendi", pending: "bekliyor", overdue: "gecikmiş" };

const PENDING = new Set(["range_pending_fleet_approval", "fleet_approval_pending", "tow_pending_fleet_approval"]);
const CANCELLED = new Set(["cancelled", "no_mechanic_available"]);
const SPEND = new Set(["accepted", "repairing", "completed"]); // firm price approved
const tabOf = (s: string) => (PENDING.has(s) ? "pending" : s === "completed" ? "done" : CANCELLED.has(s) ? "cancelled" : "ongoing");
const TABS = [
  { key: "pending", label: "Onay bekleyen" },
  { key: "ongoing", label: "Devam eden" },
  { key: "done", label: "Tamamlanan" },
  { key: "cancelled", label: "İptal" },
] as const;

const BADGE: Record<string, string> = {
  pending: "bg-accent/10 text-accent-dark ring-accent/30",
  ongoing: "bg-sky-50 text-sky-800 ring-sky-200",
  done: "bg-green-50 text-green-800 ring-green-200",
  cancelled: "bg-panel text-muted ring-panel-line",
};

const TRUCK_STATE = {
  moving: { label: "Yolda", color: "#16a34a" },
  stopped: { label: "Duruyor", color: "#d97706" },
  breakdown: { label: "Arıza · aktif iş", color: "#dc2626" },
  stale: { label: "Konum eski", color: "#8a8478" },
};
const STALE_MIN = 15;

const trDate = (iso: string) => new Date(iso).toLocaleDateString("tr-TR", { day: "numeric", month: "short", year: "numeric" });
const ago = (min: number) => (min < 1 ? "az önce" : min < 60 ? `${min} dk önce` : `${Math.floor(min / 60)} sa önce`);
const range = (j: JobRow) =>
  j.price_range_min != null && j.price_range_max != null ? `${formatTRY(j.price_range_min)}–${formatTRY(j.price_range_max)}` : null;

function jobTitle(j: JobRow) {
  if (j.request_type === "tow_only") return "Sadece çekici";
  if (j.request_type === "tow_and_repair") return "Çekici + tamir";
  return j.category ? (CATEGORY_TR[j.category] ?? "Diğer arıza") : "Arıza belirsiz";
}
const issue = (j: JobRow) => (j.subcategory ? (j.category && ISSUE_TR[j.category]?.[j.subcategory]) || "Diğer" : null);
const spendKey = (j: JobRow) => (j.request_type === "repair" ? (j.category ? (CATEGORY_TR[j.category] ?? "Diğer") : "Diğer") : jobTitle(j));

function Bars({ rows }: { rows: [string, number][] }) {
  if (rows.length === 0) return <p className="text-sm text-muted">Bu ay onaylanmış harcama yok.</p>;
  const max = Math.max(...rows.map(([, v]) => v));
  return (
    <ul className="flex flex-col gap-3">
      {rows.map(([k, v]) => (
        <li key={k}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{k}</span>
            <span className="font-semibold tabular-nums">{formatTRY(v)}</span>
          </div>
          <div className="h-2 rounded-full bg-panel">
            <div className="h-2 rounded-full bg-accent" style={{ width: `${Math.max(4, (v / max) * 100)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Kpi({ label, value, sub, hot }: { label: string; value: React.ReactNode; sub?: React.ReactNode; hot?: boolean }) {
  return (
    <div className={`card p-4 ${hot ? "border-accent bg-accent text-white" : ""}`}>
      <div className={`text-xs font-medium ${hot ? "text-white/85" : "text-muted"}`}>{label}</div>
      <div className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">{value}</div>
      {sub && <div className={`mt-1 text-xs ${hot ? "text-white/85" : "text-muted"}`}>{sub}</div>}
    </div>
  );
}

export default async function FleetDashboardPage({ searchParams }: PageProps<"/fleet">) {
  const profile = await getProfile();
  const requestTime = new Date();

  if (!profile?.fleet_id) {
    return (
      <div>
        <h1 className="mb-2 text-2xl font-bold">Filo Paneli</h1>
        <p className="text-sm text-muted">Bu hesap bir filoya bağlı değil.</p>
      </div>
    );
  }

  // Tenant isolation: every query below filters on the signed-in manager's
  // own fleet_id (demo stand-in for the Supabase RLS policies).
  const fleetId = profile.fleet_id;
  const fleet = db.fleets.find((f) => f.id === fleetId);
  const jobs = db.jobs.filter((j) => j.fleet_id === fleetId).sort((x, y) => y.created_at.localeCompare(x.created_at));
  const jobIds = new Set(jobs.map((j) => j.id));
  const latestQuoteByJob = new Map<string, { total: number; status: string }>();
  for (const q of db.quotes) {
    if (!jobIds.has(q.job_id)) continue;
    // An accepted quote is the approved price; a later pending revision must not replace it.
    if (latestQuoteByJob.get(q.job_id)?.status === "accepted" && q.status !== "accepted") continue;
    latestQuoteByJob.set(q.job_id, q);
  }
  const nameOf = (id: string | null) => db.profiles.find((p) => p.id === id)?.full_name ?? "—";

  // §13 — every fleet-sponsored request routes here at whichever of the
  // three real gates it's sitting at (range, firm repair price, tow price),
  // whatever the amount.
  const pendingJobs = jobs.filter((j) => PENDING.has(j.status));
  const openJobs = jobs.filter((j) => j.status !== "completed" && !CANCELLED.has(j.status));

  // Spend = firm (approved) prices, bucketed by calendar month of the request.
  const monthStart = new Date(requestTime.getFullYear(), requestTime.getMonth(), 1);
  const lastMonthStart = new Date(requestTime.getFullYear(), requestTime.getMonth() - 1, 1);
  const spendJobs = jobs.filter((j) => SPEND.has(j.status) && latestQuoteByJob.has(j.id));
  const amount = (j: JobRow) => latestQuoteByJob.get(j.id)!.total;
  const thisMonthJobs = spendJobs.filter((j) => new Date(j.created_at) >= monthStart);
  const spendThis = thisMonthJobs.reduce((s, j) => s + amount(j), 0);
  const spendLast = spendJobs
    .filter((j) => { const d = new Date(j.created_at); return d >= lastMonthStart && d < monthStart; })
    .reduce((s, j) => s + amount(j), 0);
  const diffPct = spendLast > 0 ? Math.round(((spendThis - spendLast) / spendLast) * 100) : null;
  const sumBy = (key: (j: JobRow) => string) => {
    const m = new Map<string, number>();
    for (const j of thisMonthJobs) m.set(key(j), (m.get(key(j)) ?? 0) + amount(j));
    return [...m].sort((a, b) => b[1] - a[1]);
  };

  // Trucks + live state.
  // openJobs is newest-first; keep the first (newest) job per plate.
  const activeJobByPlate = new Map<string, JobRow>();
  for (const j of openJobs) if (j.truck_plate && !activeJobByPlate.has(j.truck_plate)) activeJobByPlate.set(j.truck_plate, j);
  const trucks: TruckView[] = db.trucks
    .filter((t) => t.fleet_id === fleetId)
    .map((t) => {
      const minutes = Math.max(0, Math.round((requestTime.getTime() - new Date(t.last_seen_at).getTime()) / 60000));
      const job = activeJobByPlate.get(t.plate);
      const stale = minutes > STALE_MIN;
      const state = TRUCK_STATE[stale ? "stale" : job ? "breakdown" : t.motion];
      return {
        id: t.id, plate: t.plate, driver: nameOf(t.driver_id), lat: t.lat, lng: t.lng, place: t.place,
        label: state.label, color: state.color, ago: ago(minutes), stale,
        job: job ? `${jobTitle(job)} · ${STATUS_TR[job.status] ?? job.status}${job.provider_name ? ` · ${job.provider_name}` : ""}` : null,
      };
    })
    // exceptions first: breakdown, stale, then the rest
    .sort((a, b) => Number(!!b.job) - Number(!!a.job) || Number(b.stale) - Number(a.stale));
  const moving = trucks.filter((t) => t.label === TRUCK_STATE.moving.label).length;
  const brokenCount = trucks.filter((t) => t.job && !t.stale).length;
  const staleCount = trucks.filter((t) => t.stale).length;

  const tabParam = (await searchParams).tab;
  const tab = TABS.some((t) => t.key === tabParam) ? (tabParam as string) : "pending";
  const tabJobs = jobs.filter((j) => tabOf(j.status) === tab);
  const countOf = (k: string) => jobs.filter((j) => tabOf(j.status) === k).length;

  function amountText(j: JobRow) {
    const q = latestQuoteByJob.get(j.id);
    if (j.status === "range_pending_fleet_approval") return `${range(j) ?? "—"} aralık · KDV dahil`;
    if (q) return `${formatTRY(q.total)} ${q.status === "pending" ? "teklif" : j.status === "completed" ? "kesin" : "onaylı"} · KDV dahil`;
    const r = range(j);
    if (r) return `${r} ${j.range_accepted_at ? "onaylı aralık" : "aralık"}`;
    return "—";
  }

  const roster = db.fleet_drivers.filter((r) => r.fleet_id === fleetId);
  const invites = db.fleet_invites.filter((i) => i.fleet_id === fleetId);
  const invoices = db.fleet_invoices.filter((i) => i.fleet_id === fleetId);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">{fleet?.name ?? "Filo"}</h1>
        <p className="mt-1 text-sm text-muted">
          Şoförlerinizin tüm tamir ve çekici talepleri, tutarı ne olursa olsun onayınıza gelir. Ödeme vadesi: {fleet?.net_terms_days} gün.
        </p>
      </div>

      <EscalationAlert />

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Aktif tır (yolda / toplam)" value={`${moving} / ${trucks.length}`} sub={`${brokenCount} arızalı · ${staleCount} konum eski`} />
        <Kpi label="Açık işler" value={openJobs.length} sub={`${countOf("ongoing")} devam ediyor`} />
        <Kpi
          label="Onayınızı bekleyen"
          value={pendingJobs.length}
          hot={pendingJobs.length > 0}
          sub={pendingJobs.length > 0 ? <Link href="?tab=pending#isler" className="underline">Hemen incele →</Link> : "Bekleyen karar yok"}
        />
        <Kpi
          label="Bu ay harcama"
          value={formatTRY(spendThis)}
          sub={diffPct == null ? "Geçen ay harcama yok" : `Geçen ay ${formatTRY(spendLast)} · ${diffPct > 0 ? "▲" : diffPct < 0 ? "▼" : "="} %${Math.abs(diffPct)}`}
        />
      </section>

      <section>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
          <h2 className="text-lg font-bold">Tırlarınız nerede?</h2>
          <ul className="flex flex-wrap gap-3 text-xs text-muted">
            {Object.values(TRUCK_STATE).map((s) => (
              <li key={s.label} className="flex items-center gap-1.5">
                <span className="size-2.5 rounded-full" style={{ background: s.color }} />
                {s.label}
              </li>
            ))}
          </ul>
        </div>
        {trucks.length === 0 ? (
          <p className="card p-4 text-sm text-muted">Henüz konumu bilinen tır yok.</p>
        ) : (
          <FleetLive trucks={trucks} />
        )}
        <p className="mt-2 text-xs text-muted">
          Gizlilik: Konumlar yalnızca bu filoya ait araçlar için, sürücünün son bildirdiği noktadır; başka filolar bu
          verileri göremez. {STALE_MIN} dakikadan eski konumlar uyarıyla gösterilir. Harita{" "}
          {requestTime.toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })} itibarıyla durumu gösterir; güncellemek için
          sayfayı yenileyin. Bu ekrandaki veriler demo verisidir.
        </p>
      </section>

      <section id="isler">
        <h2 className="mb-3 text-lg font-bold">İşler</h2>
        <nav className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-panel p-1 sm:flex" aria-label="İş filtresi">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={`?tab=${t.key}#isler`}
              scroll={false}
              aria-current={tab === t.key ? "page" : undefined}
              className={`flex-1 whitespace-nowrap rounded-lg px-3 py-2 text-center text-sm font-semibold transition ${tab === t.key ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {t.label} <span className={t.key === "pending" && countOf("pending") > 0 ? "text-accent" : ""}>({countOf(t.key)})</span>
            </Link>
          ))}
        </nav>

        {tabJobs.length === 0 ? (
          <p className="card p-6 text-center text-sm text-muted">Bu listede iş yok.</p>
        ) : tab === "pending" ? (
          <div className="flex flex-col gap-3">
            {tabJobs.map((j) => {
              const gateLabel =
                j.status === "range_pending_fleet_approval"
                  ? "Fiyat aralığı onayı — usta henüz yola çıkmadı"
                  : j.status === "tow_pending_fleet_approval"
                    ? "Çekici fiyatı onayı"
                    : "Kesin fiyat onayı — usta arızayı yerinde inceledi";
              // §23 — display of the driver's silent 15-min clock, not a
              // separate deadline the fleet manager is held to.
              const pendingMinutes = j.fleet_pending_since ? Math.round((requestTime.getTime() - new Date(j.fleet_pending_since).getTime()) / 60000) : null;
              const escalated = !!j.fleet_escalated_at;
              return (
                <div key={j.id} className={`card flex flex-col gap-3 p-4 ${escalated ? "border-red-300 bg-red-50" : ""}`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">
                        {jobTitle(j)}
                        {issue(j) ? ` — ${issue(j)}` : ""}
                        {j.truck_plate && <span className="ml-1 font-mono">· {j.truck_plate}</span>}
                        {escalated && <span className="ml-2 text-xs text-red-700">● şoför tekrar hatırlattı</span>}
                      </div>
                      <div className="mt-0.5 text-lg font-bold tabular-nums">{amountText(j)}</div>
                      <div className="text-sm text-muted">
                        {nameOf(j.driver_id)}
                        {j.provider_name && ` · ${j.provider_name}`}
                        {j.location && ` · ${j.location}`}
                        {pendingMinutes != null && ` · ${pendingMinutes} dk bekliyor`}
                      </div>
                      <div className="mt-1 text-xs text-muted">{gateLabel}</div>
                      {j.status === "range_pending_fleet_approval" && j.range_comment && (
                        <div className="mt-1 text-xs italic text-muted">&ldquo;{j.range_comment}&rdquo;</div>
                      )}
                    </div>
                    <form action={approveFleetJob.bind(null, j.id, j.status)}>
                      <button type="submit" className="btn-primary w-full sm:w-auto">Onayla</button>
                    </form>
                  </div>
                  <form
                    action={async (formData: FormData) => {
                      "use server";
                      await declineFleetJob(j.id, String(formData.get("reason") ?? ""));
                    }}
                    className="flex gap-2"
                  >
                    <input name="reason" placeholder="Gerekçe (şoföre gösterilir)" aria-label="Ret gerekçesi" className="field mt-0 flex-1" />
                    <button type="submit" className="rounded-lg border border-red-700 px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50">
                      Reddet
                    </button>
                  </form>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-panel-line bg-panel/60 text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">İş türü</th>
                  <th className="px-4 py-2.5 font-semibold">Plaka</th>
                  <th className="px-4 py-2.5 font-semibold">Sürücü</th>
                  <th className="px-4 py-2.5 font-semibold">Servis / çekici</th>
                  <th className="px-4 py-2.5 font-semibold">Durum</th>
                  <th className="px-4 py-2.5 text-right font-semibold">Tutar</th>
                  <th className="px-4 py-2.5 font-semibold">Tarih</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-panel-line">
                {tabJobs.map((j) => (
                  <tr key={j.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="font-medium">{jobTitle(j)}</div>
                      {issue(j) && <div className="text-xs text-muted">{issue(j)}</div>}
                      {j.status === "cancelled" && j.cancel_reason && <div className="text-xs text-muted">Gerekçe: {j.cancel_reason}</div>}
                    </td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">{j.truck_plate ?? "—"}</td>
                    <td className="px-4 py-3">{nameOf(j.driver_id)}</td>
                    <td className="px-4 py-3">{j.provider_name ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${BADGE[tabOf(j.status)]}`}>
                        {STATUS_TR[j.status] ?? j.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">{amountText(j)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">{trDate(j.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-1 text-base font-bold">Bu ay — kategoriye göre</h2>
          <p className="mb-4 text-xs text-muted">Onaylanan kesin fiyatlar, KDV dahil. Ödeme doğrudan servise / çekiciye yapılır.</p>
          <Bars rows={sumBy(spendKey)} />
        </div>
        <div className="card p-5">
          <h2 className="mb-1 text-base font-bold">Bu ay — tıra göre</h2>
          <p className="mb-4 text-xs text-muted">Plaka bazında onaylanan harcama, KDV dahil.</p>
          <Bars rows={sumBy((j) => j.truck_plate ?? "Plakasız")} />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-1 text-base font-bold">Şoförler ({roster.length})</h2>
          {roster.length === 0 ? (
            <p className="mb-4 text-sm text-muted">Henüz bağlı şoför yok — başlamak için bir katılım bağlantısı gönderin.</p>
          ) : (
            <ul className="mb-4 flex flex-wrap gap-2 pt-2">
              {roster.map((r) => (
                <li key={r.driver_id} className="rounded-full bg-panel px-3 py-1 text-sm">{nameOf(r.driver_id)}</li>
              ))}
            </ul>
          )}
          <p className="mb-3 text-xs text-muted">
            Her bağlantı tek bir şoför için, bir kez kullanılır. SMS, WhatsApp veya e-postayla gönderebilirsiniz —
            şoförün katılıp profilini doldurması için filonuzun onaylanmasını beklemesi gerekmez.
          </p>
          <form action={generateFleetInvite} className="mb-3">
            <button type="submit" className="btn-primary">Şoför katılım bağlantısı oluştur</button>
          </form>
          {invites.length > 0 && (
            <ul className="flex flex-col gap-1 text-xs">
              {invites.map((inv) => {
                const expired = new Date(inv.expires_at) < requestTime;
                const statusLabel = inv.used_by ? `${trDate(inv.used_at!)} tarihinde kullanıldı` : expired ? "süresi doldu" : "henüz kullanılmadı";
                return (
                  <li key={inv.id} className={`break-all ${inv.used_by || expired ? "text-muted" : ""}`}>
                    <code className="rounded bg-panel px-1">callusta://join-fleet?token={inv.token}</code> — {statusLabel}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="card p-5">
          <h2 className="mb-2 text-base font-bold">Fatura geçmişi ({invoices.length})</h2>
          {invoices.length === 0 ? (
            <p className="text-sm text-muted">
              Henüz fatura kaydı yok. Uygulama içinden kartla ödeme alınmıyor; servis ve çekici ücretleri doğrudan hizmet verene ödenir.
            </p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {invoices.map((inv) => (
                <li key={inv.id}>
                  {formatTRY(inv.amount)} · {INVOICE_STATUS_TR[inv.status] ?? inv.status} · düzenlenme {trDate(inv.issued_at)}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}

import Link from "next/link";
import { demoAge, type JobRow } from "@/lib/demo/db";
import { getFleetData } from "@/lib/data/fleet";
import ShowOnMap from "./ShowOnMap";
import { getProfile } from "@/lib/auth/profile";
import { isPublicDemoBuild, isSupabaseConfigured } from "@/lib/supabase/config";
import { approveFleetJob, declineFleetJob, generateFleetInvite } from "./actions";
import EscalationAlert from "./EscalationAlert";
import Vehicles from "./Vehicles";
import FleetLive, { type TruckView } from "./FleetLive";
import { formatTRY } from "@/lib/money";
import { getLang } from "../get-lang";
import { FLEET_DICT, type FleetDict } from "./fleet-i18n";

const PENDING = new Set(["range_pending_fleet_approval", "fleet_approval_pending", "tow_pending_fleet_approval"]);
const CANCELLED = new Set(["cancelled", "no_mechanic_available"]);
const SPEND = new Set(["accepted", "repairing", "completed"]); // firm price approved
const tabOf = (s: string) => (PENDING.has(s) ? "pending" : s === "completed" ? "done" : CANCELLED.has(s) ? "cancelled" : "ongoing");
const TABS = ["pending", "ongoing", "done", "cancelled"] as const;

const BADGE: Record<string, string> = {
  pending: "bg-accent/10 text-accent-dark ring-accent/30",
  ongoing: "bg-sky-50 text-sky-800 ring-sky-200",
  done: "bg-green-50 text-green-800 ring-green-200",
  cancelled: "bg-panel text-muted ring-panel-line",
};

const TRUCK_COLOR = { moving: "#16a34a", stopped: "#d97706", breakdown: "#dc2626", stale: "#8a8478" };
const STALE_MIN = 15;

const range = (j: JobRow) =>
  j.price_range_min != null && j.price_range_max != null ? `${formatTRY(j.price_range_min)}–${formatTRY(j.price_range_max)}` : null;

function jobTitle(t: FleetDict, j: JobRow) {
  if (j.request_type === "tow_only") return t.towOnly;
  if (j.request_type === "tow_and_repair") return t.towAndRepair;
  return j.category ? (t.category[j.category] ?? t.otherFault) : t.unknownFault;
}
const issue = (t: FleetDict, j: JobRow) => (j.subcategory ? (j.category && t.issue[j.category]?.[j.subcategory]) || t.other : null);
const spendKey = (t: FleetDict, j: JobRow) => (j.request_type === "repair" ? (j.category ? (t.category[j.category] ?? t.other) : t.other) : jobTitle(t, j));

function Bars({ rows, empty }: { rows: [string, number][]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-muted">{empty}</p>;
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
    <div className={`rounded-2xl p-4 sm:p-5 ${hot ? "bg-accent text-white shadow-[0_18px_40px_-18px_rgba(214,83,28,0.9)]" : "bg-white/[0.06] ring-1 ring-white/10"}`}>
      <div className="text-[11px] font-bold tracking-[0.12em] text-white/65 uppercase">{label}</div>
      <div className="mt-2 text-3xl font-black tracking-tight tabular-nums sm:text-4xl">{value}</div>
      {sub && <div className="mt-1.5 text-xs text-white/75">{sub}</div>}
    </div>
  );
}

/** Eyebrow + title, same rhythm as the landing page sections. */
function SectionTitle({ eyebrow, title, children }: { eyebrow: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="text-xs font-extrabold tracking-[0.12em] text-accent-dark uppercase">{eyebrow}</p>
        <h2 className="mt-1 text-2xl font-black tracking-tight sm:text-3xl">{title}</h2>
      </div>
      {children}
    </div>
  );
}

export default async function FleetDashboardPage({ searchParams }: PageProps<"/fleet">) {
  const profile = await getProfile();
  const publicDemo = isPublicDemoBuild();
  const requestTime = new Date();
  const t = FLEET_DICT[await getLang()];
  // Client components get plain strings only (no functions across the server boundary).
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { privacy: _privacy, ...mapText } = t.map;
  const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(t.locale, { day: "numeric", month: "short", year: "numeric" });

  if (!profile?.fleet_id) {
    return (
      <div>
        <h1 className="mb-2 text-2xl font-bold">{t.panelTitle}</h1>
        <p className="text-sm text-muted">{t.noFleet}</p>
      </div>
    );
  }

  // Tenant isolation: every query below filters on the signed-in manager's
  // own fleet_id (demo stand-in for the Supabase RLS policies).
  const fleetId = profile.fleet_id;
  const { fleet, jobs, quotes, roster, names, invites, invoices, trucks: truckRows, vehicles, depots, vehiclesError } = await getFleetData(fleetId);
  const jobIds = new Set(jobs.map((j) => j.id));
  const latestQuoteByJob = new Map<string, { total: number; status: string }>();
  for (const q of quotes) {
    if (!jobIds.has(q.job_id)) continue;
    // An accepted quote is the approved price; a later pending revision must not replace it.
    if (latestQuoteByJob.get(q.job_id)?.status === "accepted" && q.status !== "accepted") continue;
    latestQuoteByJob.set(q.job_id, q);
  }
  const nameOf = (id: string | null) => (id && names[id]) || "—";
  const activeVehicles = vehicles.filter((v) => !v.archived_at).length;
  const pendingFleet = fleet?.status === "pending";
  // Writes need an approved fleet, a real database and a non-public build; the DB enforces the same.
  const canWriteVehicles = fleet?.status === "approved" && !publicDemo && isSupabaseConfigured();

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
  const destinationOf = new Map(vehicles.map((v) => [v.id, v.destination]));
  const trucks: TruckView[] = truckRows
    .map((tr) => {
      const minutes = Math.max(0, Math.round((isSupabaseConfigured() ? requestTime.getTime() - new Date(tr.last_seen_at).getTime() : demoAge(tr.last_seen_at, requestTime.getTime())) / 60000));
      const job = activeJobByPlate.get(tr.plate);
      const stale = minutes > STALE_MIN;
      const state: TruckView["state"] = stale ? "stale" : job ? "breakdown" : tr.motion;
      return {
        id: tr.id, plate: tr.plate, driver: nameOf(tr.driver_id), lat: tr.lat, lng: tr.lng, place: tr.place,
        model: tr.model ?? null, route: tr.route ?? null, progress: tr.progress ?? null, dir: tr.dir ?? 1,
        destination: destinationOf.get(tr.id) ?? null,
        state, label: t.truckState[state], color: TRUCK_COLOR[state], ago: t.ago(minutes), stale,
        job: job ? `${jobTitle(t, job)} · ${t.status[job.status] ?? job.status}${job.provider_name ? ` · ${job.provider_name}` : ""}` : null,
      };
    })
    // exceptions first: breakdown, stale, then the rest
    .sort((a, b) => Number(!!b.job) - Number(!!a.job) || Number(b.stale) - Number(a.stale));
  const moving = trucks.filter((tr) => tr.state === "moving").length;
  const brokenCount = trucks.filter((tr) => tr.job && !tr.stale).length;
  const staleCount = trucks.filter((tr) => tr.stale).length;

  const tabParam = (await searchParams).tab;
  const tab = TABS.some((k) => k === tabParam) ? (tabParam as string) : "pending";
  const tabJobs = jobs.filter((j) => tabOf(j.status) === tab);
  const fleetPlates = new Set(trucks.map((tr) => tr.plate));
  const countOf = (k: string) => jobs.filter((j) => tabOf(j.status) === k).length;

  function amountText(j: JobRow) {
    const q = latestQuoteByJob.get(j.id);
    if (j.status === "range_pending_fleet_approval") return t.amount.range(range(j) ?? "—");
    if (q) return `${formatTRY(q.total)} ${q.status === "pending" ? t.amount.quote : j.status === "completed" ? t.amount.firm : t.amount.approved} · ${t.amount.vat}`;
    const r = range(j);
    if (r) return `${r} ${j.range_accepted_at ? t.amount.approvedRange : t.amount.rangeWord}`;
    return "—";
  }

  return (
    <div className="flex flex-col gap-10">
      {publicDemo && <p role="note" className="rounded-xl border border-panel-line bg-white px-4 py-3 text-sm text-muted">{t.publicDemoReadOnly}</p>}
      <section className="relative overflow-hidden rounded-3xl bg-ink p-5 text-white sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full bg-accent/25 blur-3xl" />
        <p className="relative inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold">
          <span className="size-2 rounded-full bg-signal" /> {t.live}
        </p>
        <h1 className="relative mt-4 text-3xl font-black tracking-tight sm:text-4xl">{fleet?.name ?? t.fleet}</h1>
        <p className="relative mt-2 max-w-2xl text-sm leading-relaxed text-white/75">
          {t.summary(activeVehicles, roster.length, fleet?.tax_number ?? null, fleet?.net_terms_days)} {t.summary2}
        </p>
        <div className="relative mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label={t.kpi.trucks} value={vehiclesError ? "—" : activeVehicles} sub={trucks.length > 0 ? t.kpi.trucksSub(moving, brokenCount, staleCount) : t.kpi.noLive} />
        <Kpi label={t.kpi.open} value={openJobs.length} sub={t.kpi.openSub(countOf("ongoing"))} />
        <Kpi
          label={t.kpi.pending}
          value={pendingJobs.length}
          hot={pendingJobs.length > 0}
          sub={pendingJobs.length > 0 ? <Link href="?tab=pending#isler" className="underline">{t.kpi.reviewNow}</Link> : t.kpi.noPending}
        />
        <Kpi
          label={t.kpi.spend}
          value={formatTRY(spendThis)}
          sub={diffPct == null ? t.kpi.noLastSpend : `${t.kpi.lastMonth} ${formatTRY(spendLast)} · ${diffPct > 0 ? "▲" : diffPct < 0 ? "▼" : "="} ${t.kpi.pct(Math.abs(diffPct))}`}
        />
        </div>
      </section>

      <EscalationAlert text={t.escalation} />

      <section id="araclar">
        <SectionTitle eyebrow={t.vehicles.eyebrow} title={t.vehicles.title} />
        {pendingFleet && <p role="status" className="card mb-4 border-accent/40 bg-accent/10 p-4 text-sm font-medium">{t.vehicles.pendingBanner}</p>}
        {publicDemo && <p className="mb-4 text-xs text-muted">{t.vehicles.demoNote}</p>}
        {vehiclesError ? (
          <p role="alert" className="card border-red-300 bg-red-50 p-4 text-sm font-medium text-red-700">{t.vehicles.loadError}</p>
        ) : (
          <Vehicles
            t={t.vehicles}
            vehicles={vehicles}
            depots={depots}
            drivers={roster.map((r) => ({ id: r.driver_id, name: nameOf(r.driver_id) }))}
            canWrite={canWriteVehicles}
          />
        )}
      </section>

      <section>
        <SectionTitle eyebrow={t.map.eyebrow} title={t.map.title}>
          <ul className="flex flex-wrap gap-2 text-xs font-medium text-muted">
            {(Object.keys(TRUCK_COLOR) as (keyof typeof TRUCK_COLOR)[]).map((k) => (
              <li key={k} className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 ring-1 ring-panel-line">
                <span className="size-2.5 rounded-full" style={{ background: TRUCK_COLOR[k] }} />
                {t.truckState[k]}
              </li>
            ))}
          </ul>
        </SectionTitle>
        {trucks.length === 0 ? (
          <p className="card p-4 text-sm text-muted">{t.map.empty}</p>
        ) : (
          <FleetLive trucks={trucks} text={mapText} />
        )}
        <p className="mt-2 text-xs text-muted">
          {t.map.privacy(STALE_MIN, requestTime.toLocaleTimeString(t.locale, { hour: "2-digit", minute: "2-digit" }), !isSupabaseConfigured())}
        </p>
      </section>

      <section id="isler">
        <SectionTitle eyebrow={t.jobs.eyebrow} title={t.jobs.title} />
        <nav className="mb-4 grid grid-cols-2 gap-1 rounded-2xl bg-panel p-1 sm:inline-flex sm:rounded-full" aria-label={t.jobs.filter}>
          {TABS.map((k) => (
            <Link
              key={k}
              href={`?tab=${k}#isler`}
              scroll={false}
              aria-current={tab === k ? "page" : undefined}
              className={`flex-1 whitespace-nowrap rounded-full px-4 py-2 text-center text-sm font-semibold transition ${tab === k ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}
            >
              {t.tabs[k]} <span className={k === "pending" && countOf("pending") > 0 ? "text-accent" : ""}>({countOf(k)})</span>
            </Link>
          ))}
        </nav>

        {tabJobs.length === 0 ? (
          <p className="card p-6 text-center text-sm text-muted">{t.jobs.empty}</p>
        ) : tab === "pending" ? (
          <div className="flex flex-col gap-3">
            {tabJobs.map((j) => {
              const gateLabel =
                j.status === "range_pending_fleet_approval"
                  ? t.jobs.gateRange
                  : j.status === "tow_pending_fleet_approval"
                    ? t.jobs.gateTow
                    : t.jobs.gateFirm;
              // §23 — display of the driver's silent 15-min clock, not a
              // separate deadline the fleet manager is held to.
              const pendingMinutes = j.fleet_pending_since ? Math.round((requestTime.getTime() - new Date(j.fleet_pending_since).getTime()) / 60000) : null;
              const escalated = !!j.fleet_escalated_at;
              return (
                <div key={j.id} className={`card flex flex-col gap-3 p-4 ${escalated ? "border-red-300 bg-red-50" : ""}`}>
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold">
                        {jobTitle(t, j)}
                        {issue(t, j) ? ` — ${issue(t, j)}` : ""}
                        {j.truck_plate && <span className="ml-1 font-mono">· {j.truck_plate}</span>}
                        {escalated && <span className="ml-2 text-xs text-red-700">{t.jobs.reminded}</span>}
                      </div>
                      <div className="mt-0.5 text-lg font-bold tabular-nums">{amountText(j)}</div>
                      <div className="text-sm text-muted">
                        {nameOf(j.driver_id)}
                        {j.provider_name && ` · ${j.provider_name}`}
                        {j.location && ` · ${j.location}`}
                        {pendingMinutes != null && ` · ${t.jobs.waiting(pendingMinutes)}`}
                      </div>
                      <div className="mt-1 text-xs text-muted">{gateLabel}</div>
                      {j.status === "range_pending_fleet_approval" && j.range_comment && (
                        <div className="mt-1 text-xs italic text-muted">&ldquo;{j.range_comment}&rdquo;</div>
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2 sm:flex-col sm:items-stretch">
                      {!publicDemo && (
                        <form action={approveFleetJob.bind(null, j.id, j.status)}>
                          <button type="submit" className="btn-primary w-full sm:w-auto">{t.jobs.approve}</button>
                        </form>
                      )}
                      {j.truck_plate && fleetPlates.has(j.truck_plate) && <ShowOnMap plate={j.truck_plate} label={t.jobs.showOnMap} urgent={escalated} />}
                    </div>
                  </div>
                  {!publicDemo && (
                    <form
                      action={async (formData: FormData) => {
                        "use server";
                        await declineFleetJob(j.id, String(formData.get("reason") ?? ""));
                      }}
                      className="flex gap-2"
                    >
                      <input name="reason" placeholder={t.jobs.reasonPlaceholder} aria-label={t.jobs.reasonLabel} className="field mt-0 flex-1" />
                      <button type="submit" className="rounded-lg border border-red-700 px-4 text-sm font-semibold text-red-700 transition hover:bg-red-50">
                        {t.jobs.decline}
                      </button>
                    </form>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-panel-line bg-panel/60 text-xs uppercase tracking-wide text-muted">
                <tr>
                  {t.jobs.cols.map((c, i) => (
                    <th key={c} className={`px-4 py-2.5 font-semibold ${i === 5 ? "text-right" : ""}`}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-panel-line">
                {tabJobs.map((j) => (
                  <tr key={j.id} className="align-top">
                    <td className="px-4 py-3">
                      <div className="font-medium">{jobTitle(t, j)}</div>
                      {issue(t, j) && <div className="text-xs text-muted">{issue(t, j)}</div>}
                      {j.status === "cancelled" && j.cancel_reason && <div className="text-xs text-muted">{t.jobs.reason}: {j.cancel_reason}</div>}
                    </td>
                    <td className="px-4 py-3 font-mono whitespace-nowrap">
                      {j.truck_plate ?? "—"}
                      {tab === "ongoing" && j.truck_plate && fleetPlates.has(j.truck_plate) && (
                        <div className="mt-1 font-sans"><ShowOnMap plate={j.truck_plate} label={t.jobs.showOnMap} /></div>
                      )}
                    </td>
                    <td className="px-4 py-3">{nameOf(j.driver_id)}</td>
                    <td className="px-4 py-3">{j.provider_name ?? "—"}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${BADGE[tabOf(j.status)]}`}>
                        {t.status[j.status] ?? j.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold whitespace-nowrap tabular-nums">{amountText(j)}</td>
                    <td className="px-4 py-3 whitespace-nowrap text-muted">{fmtDate(j.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <SectionTitle eyebrow={t.spend.eyebrow} title={t.spend.title} />
        <div className="grid gap-4 lg:grid-cols-2">
        <div className="card rounded-2xl p-5">
          <h2 className="mb-1 text-base font-bold">{t.spend.byCategory}</h2>
          <p className="mb-4 text-xs text-muted">{t.spend.byCategoryNote}</p>
          <Bars rows={sumBy((j) => spendKey(t, j))} empty={t.noSpend} />
        </div>
        <div className="card rounded-2xl p-5">
          <h2 className="mb-1 text-base font-bold">{t.spend.byTruck}</h2>
          <p className="mb-4 text-xs text-muted">{t.spend.byTruckNote}</p>
          <Bars rows={sumBy((j) => j.truck_plate ?? t.spend.noPlate).slice(0, 8)} empty={t.noSpend} />
        </div>
        </div>
      </section>

      <section>
        <SectionTitle eyebrow={t.team.eyebrow} title={t.team.title} />
        <div className="grid gap-4 lg:grid-cols-2">
        <div className="card rounded-2xl p-5">
          <h2 className="mb-1 text-base font-bold">{t.team.drivers} ({roster.length})</h2>
          {roster.length === 0 ? (
            <p className="mb-4 text-sm text-muted">{t.team.noDrivers}</p>
          ) : (
            <ul className="mb-4 flex flex-wrap gap-2 pt-2">
              {roster.slice(0, 18).map((r) => (
                <li key={r.driver_id} className="rounded-full bg-panel px-3 py-1 text-sm">{nameOf(r.driver_id)}</li>
              ))}
              {roster.length > 18 && <li className="px-2 py-1 text-sm text-muted">{t.team.moreDrivers(roster.length - 18)}</li>}
            </ul>
          )}
          <p className="mb-3 text-xs text-muted">{t.team.inviteNote}</p>
          {!publicDemo && (
            <form action={generateFleetInvite} className="mb-3">
              <button type="submit" className="btn-primary">{t.team.createInvite}</button>
            </form>
          )}
          {invites.length > 0 && (
            <ul className="flex flex-col gap-1 text-xs">
              {invites.map((inv) => {
                const expired = new Date(inv.expires_at) < requestTime;
                const statusLabel = inv.used_by ? t.team.usedOn(fmtDate(inv.used_at!)) : expired ? t.team.expired : t.team.unused;
                return (
                  <li key={inv.id} className={`break-all ${inv.used_by || expired ? "text-muted" : ""}`}>
                    <code className="rounded bg-panel px-1">callusta://join-fleet?token={inv.token}</code> — {statusLabel}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="card rounded-2xl p-5">
          <h2 className="mb-2 text-base font-bold">{t.team.invoices} ({invoices.length})</h2>
          {invoices.length === 0 ? (
            <p className="text-sm text-muted">{t.team.noInvoices}</p>
          ) : (
            <ul className="flex flex-col gap-1 text-sm">
              {invoices.map((inv) => (
                <li key={inv.id}>
                  {formatTRY(inv.amount)} · {t.invoiceStatus[inv.status] ?? inv.status} · {t.team.issued} {fmtDate(inv.issued_at)}
                </li>
              ))}
            </ul>
          )}
        </div>
        </div>
      </section>
    </div>
  );
}

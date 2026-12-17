"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import type { FleetDepot, FleetVehicle, VehicleResult } from "@/lib/data/fleet";
import { MAX_FLEET_CSV_BYTES, parseFleetTruckCsv, type FleetTruckCsvRow } from "@/lib/data/fleet-csv";
import type { FleetDict } from "./fleet-i18n";
import { addFleetVehicles, updateFleetVehicle } from "./actions";

type T = FleetDict["vehicles"];
type Driver = { id: string; name: string };
type Msg = { ok: boolean; text: string } | null;

const key = (plate: string) => plate.replace(/\s+/g, "").toLocaleUpperCase("tr-TR");
const fill = (s: string, n: number) => s.replace("{n}", String(n));
const NEW = "__new";

export default function Vehicles({ t, vehicles, depots, drivers, canWrite }: { t: T; vehicles: FleetVehicle[]; depots: FleetDepot[]; drivers: Driver[]; canWrite: boolean }) {
  const [q, setQ] = useState("");
  const [archived, setArchived] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  const [pending, start] = useTransition();
  const [editing, setEditing] = useState<FleetVehicle | null>(null);
  const [formKey, setFormKey] = useState(0); // remount forms after a successful add
  const [csv, setCsv] = useState<{ rows: FleetTruckCsvRow[]; error?: string } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (editing && d && !d.open) d.showModal();
    if (!editing && d?.open) d.close();
  }, [editing]);

  const existing = new Set(vehicles.map((v) => key(v.plate)));
  const nameOf = (id: string | null) => drivers.find((d) => d.id === id)?.name ?? "—";
  const takenBy = new Map(vehicles.filter((v) => !v.archived_at && v.assigned_driver_id).map((v) => [v.assigned_driver_id!, v.id]));
  const active = vehicles.filter((v) => !v.archived_at);
  const shown = vehicles
    .filter((v) => !!v.archived_at === archived && key(v.plate).includes(key(q)))
    .sort((a, b) => a.plate.localeCompare(b.plate));

  function run(job: () => Promise<VehicleResult>, after?: () => void) {
    setMsg(null);
    start(async () => {
      const r = await job();
      const text = r.code === "ok" && r.count ? fill(t.result.added, r.count) : (t.result[r.code] ?? t.result.failed);
      setMsg({ ok: r.code === "ok", text });
      if (r.code === "ok") after?.();
    });
  }
  const update = (id: string, op: object, after?: () => void) => run(() => updateFleetVehicle(id, op), after);

  async function onFile(file: File | undefined) {
    setCsv(null);
    if (!file) return;
    if (file.size > MAX_FLEET_CSV_BYTES) return setCsv({ rows: [], error: t.csvErrors.tooBig });
    const r = parseFleetTruckCsv(await file.text());
    setCsv({
      rows: r.rows,
      error: r.error ? (r.line ? fill(t.csvLine, r.line) : "") + (t.csvErrors[r.error] ?? t.result.failed) : undefined,
    });
  }
  const dupes = csv?.rows.filter((r) => existing.has(key(r.plate))).length ?? 0;

  function onAdd(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const g = (n: string) => String(f.get(n) ?? "").trim();
    const depot = depots.find((d) => d.id === g("depot"));
    const row = {
      plate: g("plate"), truck_type: g("truck_type"), make: g("make"), model: g("model"), year: g("year"), destination: g("destination"),
      depot_name: depot?.name ?? g("depot_name"), depot_address: depot?.address ?? g("depot_address"),
      depot_latitude: depot?.latitude ?? g("depot_latitude"), depot_longitude: depot?.longitude ?? g("depot_longitude"),
    };
    run(() => addFleetVehicles([row]), () => setFormKey((k) => k + 1));
  }

  function onEdit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing) return;
    const f = new FormData(e.currentTarget);
    const g = (n: string) => String(f.get(n) ?? "").trim();
    update(editing.id, { kind: "edit", depotId: g("depot"), fields: { plate: g("plate"), truck_type: g("truck_type"), make: g("make"), model: g("model"), year: g("year"), destination: g("destination") } }, () => setEditing(null));
  }

  return (
    <div className="flex flex-col gap-4">
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {([["active", active.length], ["assigned", active.filter((v) => v.assigned_driver_id).length], ["depots", depots.length], ["archived", vehicles.length - active.length]] as const).map(([k, n]) => (
          <div key={k} className="card p-4">
            <dt className="text-xs font-bold tracking-wide text-muted uppercase">{t.stats[k]}</dt>
            <dd className="mt-1 text-2xl font-black tabular-nums">{n}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-wrap items-center gap-3">
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} className="field mt-0 max-w-xs" />
        <div className="inline-flex gap-1 rounded-full bg-panel p-1" role="group" aria-label={t.filter}>
          {[false, true].map((a) => (
            <button key={String(a)} type="button" aria-pressed={archived === a} onClick={() => setArchived(a)}
              className={`rounded-full px-4 py-1.5 text-sm font-semibold ${archived === a ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"}`}>
              {a ? t.showArchived : t.showActive}
            </button>
          ))}
        </div>
        <a href="/fleet-trucks-template.csv" download className="ml-auto text-sm font-semibold text-accent-dark underline">{t.template}</a>
      </div>

      <div role={msg?.ok === false ? "alert" : "status"} aria-live="polite">
        {pending && <p className="text-sm text-muted">{t.saving}</p>}
        {msg && <p className={`rounded-lg px-3 py-2 text-sm font-medium ${msg.ok ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{msg.text}</p>}
      </div>

      {shown.length === 0 ? (
        <p className="card p-6 text-center text-sm text-muted">{t.empty}</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-panel-line bg-panel/60 text-xs uppercase tracking-wide text-muted">
              <tr>{t.cols.map((c, i) => <th key={c} scope="col" className={`px-4 py-2.5 font-semibold ${i === 6 && !canWrite ? "sr-only" : ""}`}>{c}</th>)}</tr>
            </thead>
            <tbody className="divide-y divide-panel-line">
              {shown.map((v) => (
                <tr key={v.id} className="align-top">
                  <td className="px-4 py-3 font-mono font-semibold whitespace-nowrap">{v.plate}</td>
                  <td className="px-4 py-3">{v.truck_type}</td>
                  <td className="px-4 py-3">{[v.make, v.model, v.year].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-4 py-3">
                    {v.depot_name ? <><span className="text-xs text-muted">{t.depotLabel}: </span>{v.depot_name}<div className="text-xs text-muted">{v.depot_address}</div></> : "—"}
                  </td>
                  <td className="px-4 py-3">{v.destination ?? "—"}</td>
                  <td className="px-4 py-3">
                    {canWrite && !v.archived_at ? (
                      <select aria-label={t.assignLabel + v.plate} value={v.assigned_driver_id ?? ""} disabled={pending} className="field mt-0 py-1"
                        onChange={(e) => update(v.id, { kind: "assign", driverId: e.target.value || null })}>
                        <option value="">{t.unassigned}</option>
                        {drivers.map((d) => <option key={d.id} value={d.id} disabled={takenBy.has(d.id) && takenBy.get(d.id) !== v.id}>{d.name}</option>)}
                      </select>
                    ) : nameOf(v.assigned_driver_id)}
                  </td>
                  <td className="px-4 py-3">
                    {canWrite && (
                      <div className="flex flex-wrap gap-2">
                        {v.archived_at ? (
                          <button type="button" disabled={pending} className="btn-ghost" onClick={() => update(v.id, { kind: "restore" })}>{t.restore}</button>
                        ) : (
                          <>
                            <button type="button" disabled={pending} className="btn-ghost" onClick={() => { setMsg(null); setEditing(v); }}>{t.edit}</button>
                            <button type="button" disabled={pending} className="btn-ghost text-red-700"
                              onClick={() => confirm(t.confirmArchive) && update(v.id, { kind: "archive" })}>{t.archive}</button>
                          </>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {canWrite && (
        <div className="grid gap-3 lg:grid-cols-2">
          <details className="card p-4">
            <summary className="cursor-pointer text-sm font-bold">{t.add}</summary>
            <AddForm key={formKey} t={t} depots={depots} pending={pending} onSubmit={onAdd} />
          </details>

          <details className="card p-4">
            <summary className="cursor-pointer text-sm font-bold">{t.importCsv}</summary>
            <div className="mt-3 flex flex-col gap-3">
              <label className="text-sm font-medium">
                {t.csvFile}
                <input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} className="field mt-1" />
              </label>
              {csv?.error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{csv.error}</p>}
              {csv && !csv.error && csv.rows.length > 0 && (
                <>
                  <p className="text-sm font-semibold">{t.preview}: {fill(t.rowsFound, csv.rows.length)}</p>
                  <div className="max-h-64 overflow-auto rounded-lg border border-panel-line">
                    <table className="w-full min-w-[520px] text-left text-xs">
                      <tbody className="divide-y divide-panel-line">
                        {csv.rows.map((r) => (
                          <tr key={r.plate} className={existing.has(key(r.plate)) ? "bg-red-50" : ""}>
                            <td className="px-2 py-1.5 font-mono font-semibold">{r.plate}</td>
                            <td className="px-2 py-1.5">{r.truck_type}</td>
                            <td className="px-2 py-1.5">{[r.make, r.model, r.year].filter(Boolean).join(" · ")}</td>
                            <td className="px-2 py-1.5">{r.depot_name}{r.destination && ` → ${r.destination}`}</td>
                            <td className="px-2 py-1.5 font-semibold text-red-700">{existing.has(key(r.plate)) ? t.inFleet : ""}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {dupes > 0 && <p role="alert" className="text-sm font-medium text-red-700">{t.result.duplicatePlate}</p>}
                  <button type="button" disabled={pending || dupes > 0} className="btn-primary" onClick={() => run(() => addFleetVehicles(csv.rows), () => setCsv(null))}>
                    {pending ? t.saving : fill(t.confirmImport, csv.rows.length)}
                  </button>
                </>
              )}
            </div>
          </details>
        </div>
      )}

      <dialog ref={dialog} onClose={() => setEditing(null)} aria-labelledby="veh-edit-title" className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl p-5 backdrop:bg-black/40">
        {editing && (
          <form onSubmit={onEdit} className="grid gap-3 sm:grid-cols-2">
            <h3 id="veh-edit-title" className="text-lg font-bold sm:col-span-2">{t.edit}: {editing.plate}</h3>
            <Field name="plate" label={t.plate} def={editing.plate} req maxLength={32} />
            <Field name="truck_type" label={t.truckType} def={editing.truck_type} req maxLength={60} />
            <Field name="make" label={t.make} def={editing.make} maxLength={60} />
            <Field name="model" label={t.model} def={editing.model} maxLength={60} />
            <Field name="year" label={t.year} def={editing.year} type="number" />
            <DepotSelect t={t} depots={depots} def={editing.depot_id} />
            <Field name="destination" label={t.destination} def={editing.destination} maxLength={240} />
            {msg?.ok === false && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 sm:col-span-2">{msg.text}</p>}
            <div className="flex gap-2 sm:col-span-2">
              <button type="submit" disabled={pending} className="btn-primary">{pending ? t.saving : t.save}</button>
              <button type="button" className="btn-ghost" onClick={() => setEditing(null)}>{t.cancel}</button>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}

function Field({ name, label, def, req, type, ...rest }: { name: string; label: string; def?: string | number | null; req?: boolean; type?: string; step?: string; maxLength?: number }) {
  return (
    <label className="text-sm font-medium">
      {label}
      <input name={name} defaultValue={def ?? ""} required={req} type={type ?? "text"} className="field mt-1" {...rest} />
    </label>
  );
}

function DepotSelect({ t, depots, def, withNew, onChange }: { t: T; depots: FleetDepot[]; def?: string | null; withNew?: boolean; onChange?: (v: string) => void }) {
  return (
    <label className="text-sm font-medium">
      {t.depot}
      <select name="depot" defaultValue={def ?? depots[0]?.id ?? NEW} onChange={(e) => onChange?.(e.target.value)} className="field mt-1" required>
        {depots.map((d) => <option key={d.id} value={d.id}>{d.name} · {d.address}</option>)}
        {(withNew || depots.length === 0) && <option value={NEW}>{t.newDepot}</option>}
      </select>
    </label>
  );
}

/** Add form: depot dropdown plus new-depot inputs when "New depot" is chosen (or none exists yet). */
function AddForm({ t, depots, pending, onSubmit }: { t: T; depots: FleetDepot[]; pending: boolean; onSubmit: (e: React.FormEvent<HTMLFormElement>) => void }) {
  const [depot, setDepot] = useState(depots[0]?.id ?? NEW);
  return (
    <form onSubmit={onSubmit} className="mt-3 grid gap-3 sm:grid-cols-2">
      <Field name="plate" label={t.plate} req maxLength={32} />
      <Field name="truck_type" label={t.truckType} req maxLength={60} />
      <Field name="make" label={t.make} maxLength={60} />
      <Field name="model" label={t.model} maxLength={60} />
      <Field name="year" label={t.year} type="number" />
      <DepotSelect t={t} depots={depots} withNew onChange={setDepot} />
      <Field name="destination" label={t.destination} maxLength={240} />
      {depot === NEW && (
        <>
          <Field name="depot_name" label={t.depotName} req maxLength={120} />
          <Field name="depot_address" label={t.depotAddress} req maxLength={240} />
          <Field name="depot_latitude" label={t.depotLat} req type="number" step="any" />
          <Field name="depot_longitude" label={t.depotLng} req type="number" step="any" />
        </>
      )}
      <p className="text-xs text-muted sm:col-span-2">{t.depotNote}</p>
      <button type="submit" disabled={pending} className="btn-primary sm:col-span-2">{pending ? t.saving : t.add}</button>
    </form>
  );
}

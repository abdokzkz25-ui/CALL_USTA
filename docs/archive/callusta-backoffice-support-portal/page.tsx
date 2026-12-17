import { createClient } from "@/lib/supabase/server";
import { assignTicketToMe, setTicketStatus } from "./actions";

const card: React.CSSProperties = { border: "1px solid #e5e7eb", borderRadius: 10, padding: 16 };
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function SupportDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const { q } = await searchParams;
  const supabase = await createClient();

  const { data: tickets } = await supabase
    .from("support_tickets")
    .select("id, subject_type, subject_id, status, priority, assigned_agent_id, notes, created_at")
    .in("status", ["open", "in_progress"])
    .order("priority", { ascending: false })
    .order("created_at", { ascending: true });

  let matchedProfiles: { id: string; full_name: string | null; email: string | null; role: string }[] = [];
  let matchedJobs: { id: string; status: string; category: string | null; description: string | null; driver_id: string; mechanic_id: string | null }[] = [];

  if (q?.trim()) {
    const query = q.trim();
    if (UUID_RE.test(query)) {
      const [{ data: job }, { data: profile }] = await Promise.all([
        supabase
          .from("jobs")
          .select("id, status, category, description, driver_id, mechanic_id")
          .eq("id", query)
          .maybeSingle(),
        supabase.from("profiles").select("id, full_name, email, role").eq("id", query).maybeSingle(),
      ]);
      if (job) matchedJobs = [job];
      if (profile) matchedProfiles = [profile];
    } else {
      // Strip characters that would break PostgREST's or=(...) filter
      // syntax (commas/parens are its own separators) — this is an
      // internal support/admin-only search, not exposed to end users,
      // but a stray comma shouldn't silently mangle the query either.
      const safe = query.replace(/[,()]/g, " ").trim();
      const { data } = await supabase
        .from("profiles")
        .select("id, full_name, email, role")
        .or(`email.ilike.%${safe}%,full_name.ilike.%${safe}%`)
        .limit(20);
      matchedProfiles = data ?? [];
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 4 }}>Support Dashboard</h1>
        <p style={{ color: "#6b7280", fontSize: 14 }}>
          Open tickets and user/job lookup. Verification-document review is deliberately not here — deferred to the
          end of the build alongside Stripe Connect (docs/callusta-technical-blueprint.md §20).
        </p>
      </div>

      <div>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>User / job lookup</h2>
        <form action="/support" style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <input
            name="q"
            defaultValue={q ?? ""}
            placeholder="Email, name, or a job/user id"
            style={{ flex: 1, maxWidth: 360, padding: "8px 12px", border: "1px solid #d1d5db", borderRadius: 6, fontSize: 14 }}
          />
          <button type="submit" style={{ background: "#1E293B", color: "#fff", border: "none", borderRadius: 6, padding: "8px 16px", fontSize: 13, cursor: "pointer" }}>
            Search
          </button>
        </form>

        {q?.trim() && (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {matchedProfiles.length === 0 && matchedJobs.length === 0 && (
              <p style={{ color: "#6b7280", fontSize: 14 }}>No match for &ldquo;{q}&rdquo;.</p>
            )}
            {matchedProfiles.map((p) => (
              <div key={p.id} style={card}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{p.full_name ?? "(no name)"} · {p.role}</div>
                <div style={{ color: "#6b7280", fontSize: 13 }}>{p.email} · {p.id}</div>
              </div>
            ))}
            {matchedJobs.map((j) => (
              <div key={j.id} style={card}>
                <div style={{ fontWeight: 600, fontSize: 14 }}>Job {j.id}</div>
                <div style={{ color: "#6b7280", fontSize: 13 }}>
                  {j.category ?? "uncategorized"} · {j.status} · driver {j.driver_id}
                  {j.mechanic_id ? ` · mechanic ${j.mechanic_id}` : ""}
                </div>
                {j.description && <div style={{ color: "#6b7280", fontSize: 13, marginTop: 4 }}>&ldquo;{j.description}&rdquo;</div>}
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 style={{ fontSize: 16, fontWeight: 700, marginBottom: 10 }}>Open tickets ({tickets?.length ?? 0})</h2>
        {!tickets || tickets.length === 0 ? (
          <p style={{ color: "#6b7280", fontSize: 14 }}>
            Nothing open — nothing in the app creates a support ticket yet either (no in-app &ldquo;contact
            support&rdquo; flow exists), so this queue is real but has no source feeding it today.
          </p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {tickets.map((t) => (
              <div key={t.id} style={{ ...card, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 14 }}>
                    {t.subject_type} {t.subject_id} · {t.priority}
                  </div>
                  <div style={{ color: "#6b7280", fontSize: 13 }}>
                    {t.status} · opened {new Date(t.created_at).toLocaleDateString()}
                    {t.assigned_agent_id ? " · assigned" : " · unassigned"}
                  </div>
                  {t.notes && <div style={{ color: "#6b7280", fontSize: 13, marginTop: 4 }}>{t.notes}</div>}
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  {!t.assigned_agent_id && (
                    <form action={assignTicketToMe.bind(null, t.id)}>
                      <button type="submit" style={{ background: "#1E293B", color: "#fff", border: "none", borderRadius: 6, padding: "6px 14px", fontSize: 13, cursor: "pointer" }}>
                        Assign to me
                      </button>
                    </form>
                  )}
                  <form action={setTicketStatus.bind(null, t.id, "resolved")}>
                    <button type="submit" style={{ background: "none", color: "#1E293B", border: "1px solid #1E293B", borderRadius: 6, padding: "6px 14px", fontSize: 13, cursor: "pointer" }}>
                      Mark resolved
                    </button>
                  </form>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

import { checkGuard } from "@/lib/agents/guard";
import { getStore } from "@/lib/agents/runLog";

const DECISIONS = ["confirmed", "edited", "discarded"] as const;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await checkGuard(request.headers);
  if (!g.ok) return Response.json({ error: g.reason }, { status: g.status });
  const store = getStore();
  // 60/min; over the limit the caller gets 429 (this call is fire-and-forget on the phone).
  if (!(await store.rateLimit(g.userId, "decision", 60, 60))) return Response.json({ error: "rate_limited" }, { status: 429 });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const d = body?.decision;
  if (!DECISIONS.includes(d)) return Response.json({ error: "bad_decision" }, { status: 400 });
  // 404 also when the run belongs to another user (no existence leak).
  return (await store.setDecision(id, g.userId, d)) ? new Response(null, { status: 204 }) : Response.json({ error: "not_found" }, { status: 404 });
}

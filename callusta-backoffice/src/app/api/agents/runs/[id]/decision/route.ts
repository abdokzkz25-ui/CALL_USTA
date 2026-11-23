import { checkGuard } from "@/lib/agents/guard";
import { setDecision } from "@/lib/agents/runLog";

const DECISIONS = ["confirmed", "edited", "discarded"] as const;

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = checkGuard(request.headers);
  if (!g.ok) return Response.json({ error: g.reason }, { status: g.status });
  const { id } = await params;
  const body = await request.json().catch(() => null);
  const d = body?.decision;
  if (!DECISIONS.includes(d)) return Response.json({ error: "bad_decision" }, { status: 400 });
  return setDecision(id, d) ? new Response(null, { status: 204 }) : Response.json({ error: "not_found" }, { status: 404 });
}

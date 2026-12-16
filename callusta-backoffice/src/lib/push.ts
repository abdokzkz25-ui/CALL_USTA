// Expo push fan-out. SERVER-ONLY: reads push_tokens with the service-role key.
// Called by a Supabase Database Webhook / server code, never by end users.
import { timingSafeEqual } from "node:crypto";

const EXPO_URL = "https://exp.host/--/api/v2/push/send";
const MAX_USERS = 100;
const EXPO_BATCH = 100; // Expo accepts at most 100 messages per request
const MAX_DATA_BYTES = 3000; // Expo caps the whole payload at ~4KB
const MAX_MESSAGES = 500; // cap tokens per call (a user may have several devices)

export type PushBody = { user_ids: string[]; title: string; body: string; data?: Record<string, unknown> };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parsePushBody(x: unknown): PushBody | null {
  if (!x || typeof x !== "object") return null;
  const o = x as Record<string, unknown>;
  const ids = o.user_ids;
  if (!Array.isArray(ids) || ids.length === 0 || ids.length > MAX_USERS) return null;
  if (!ids.every((i) => typeof i === "string" && UUID.test(i))) return null;
  if (typeof o.title !== "string" || !o.title || o.title.length > 100) return null;
  if (typeof o.body !== "string" || !o.body || o.body.length > 500) return null;
  const data = o.data ?? {};
  if (typeof data !== "object" || Array.isArray(data) || data === null) return null;
  if (JSON.stringify(data).length > MAX_DATA_BYTES) return null;
  return { user_ids: ids as string[], title: o.title, body: o.body, data: data as Record<string, unknown> };
}

function secretOk(got: string | null, want: string): boolean {
  const a = Buffer.from(got ?? "");
  const b = Buffer.from(want);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function handlePush(request: Request, env: NodeJS.ProcessEnv = process.env): Promise<Response> {
  const secret = env.PUSH_WEBHOOK_SECRET;
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret || !url || !key) return Response.json({ error: "disabled" }, { status: 503 });
  if (!secretOk(request.headers.get("x-push-secret"), secret)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const parsed = parsePushBody(await request.json().catch(() => null));
  if (!parsed) return Response.json({ error: "bad_request" }, { status: 400 });

  const rest = { apikey: key, Authorization: `Bearer ${key}` };
  const q = await fetch(`${url}/rest/v1/push_tokens?select=token&user_id=in.(${parsed.user_ids.join(",")})&limit=${MAX_MESSAGES}`, {
    headers: rest,
    signal: AbortSignal.timeout(5000),
  });
  if (!q.ok) return Response.json({ error: "upstream" }, { status: 502 });
  const tokens = ((await q.json()) as { token: string }[]).map((r) => r.token);
  if (tokens.length === 0) return Response.json({ sent: 0, removed: 0 });

  const dead: string[] = [];
  for (let i = 0; i < tokens.length; i += EXPO_BATCH) {
    const batch = tokens.slice(i, i + EXPO_BATCH);
    const res = await fetch(EXPO_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify(batch.map((to) => ({ to, title: parsed.title, body: parsed.body, data: parsed.data, sound: "default", channelId: "default" }))),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return Response.json({ error: "upstream" }, { status: 502 });
    const tickets = ((await res.json()) as { data?: { status: string; details?: { error?: string } }[] }).data ?? [];
    // Tickets are returned in request order.
    batch.forEach((t, k) => { if (tickets[k]?.details?.error === "DeviceNotRegistered") dead.push(t); });
  }
  if (dead.length) {
    // PostgREST in.() list: quote each value, escape \ and ".
    const list = dead.map((t) => `"${t.replace(/[\\"]/g, "\\$&")}"`).join(",");
    await fetch(`${url}/rest/v1/push_tokens?token=in.(${encodeURIComponent(list)})`, { method: "DELETE", headers: rest, signal: AbortSignal.timeout(5000) }).catch(() => {});
  }
  return Response.json({ sent: tokens.length - dead.length, removed: dead.length });
}

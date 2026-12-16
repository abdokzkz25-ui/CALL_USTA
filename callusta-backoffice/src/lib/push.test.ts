// Run: npx tsx src/lib/push.test.ts
import assert from "node:assert/strict";
import { handlePush, parsePushBody } from "./push";

const env = { PUSH_WEBHOOK_SECRET: "s3cret", NEXT_PUBLIC_SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "svc" } as unknown as NodeJS.ProcessEnv;
const U = "aaaaaaaa-0000-0000-0000-000000000001";
const req = (body: unknown, secret?: string) =>
  new Request("http://l/api/push", { method: "POST", headers: secret ? { "x-push-secret": secret } : {}, body: JSON.stringify(body) });

const calls: { url: string; init?: RequestInit }[] = [];
globalThis.fetch = (async (url: string, init?: RequestInit) => {
  calls.push({ url, init });
  if (url.includes("/rest/v1/push_tokens") && !init?.method) return Response.json([{ token: "T1" }, { token: "T2" }]);
  if (url.startsWith("https://exp.host")) return Response.json({ data: [{ status: "ok" }, { status: "error", details: { error: "DeviceNotRegistered" } }] });
  return new Response(null, { status: 204 });
}) as typeof fetch;

(async () => {
  assert.equal((await handlePush(req({}), env)).status, 401, "no secret");
  assert.equal((await handlePush(req({}, "wrong"), env)).status, 401, "bad secret");
  assert.equal((await handlePush(req({}, "s3cret"), {} as NodeJS.ProcessEnv)).status, 503, "unconfigured");
  assert.equal(calls.length, 0, "rejected calls never hit the network");

  const ok = { user_ids: [U], title: "t", body: "b", data: { jobId: "j" } };
  assert.ok(parsePushBody(ok));
  assert.equal(parsePushBody({ ...ok, user_ids: [] }), null);
  assert.equal(parsePushBody({ ...ok, user_ids: Array(101).fill(U) }), null);
  assert.equal(parsePushBody({ ...ok, user_ids: ["x),user_id.not.is.null"] }), null, "ids must be uuids");
  assert.equal(parsePushBody({ ...ok, title: "" }), null);
  assert.equal(parsePushBody({ ...ok, data: [] }), null);
  assert.equal(parsePushBody({ ...ok, data: { x: "a".repeat(3100) } }), null, "data capped at ~3KB");
  assert.equal((await handlePush(req({ ...ok, body: 5 }, "s3cret"), env)).status, 400);
  assert.equal(calls.length, 0, "invalid bodies never hit the network");

  const res = await handlePush(req(ok, "s3cret"), env);
  assert.deepEqual(await res.json(), { sent: 1, removed: 1 });
  const del = calls.at(-1)!;
  assert.equal(del.init?.method, "DELETE");
  assert.ok(decodeURIComponent(del.url).includes('"T2"') && !del.url.includes("T1"));

  // >100 tokens: split into Expo batches of 100; quotes/backslashes escaped in the delete filter.
  calls.length = 0;
  const many = Array.from({ length: 250 }, (_, i) => (i === 249 ? 'T"\\x' : `T${i}`));
  const prev = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.includes("/rest/v1/push_tokens") && !init?.method) return Response.json(many.map((token) => ({ token })));
    if (url.startsWith("https://exp.host")) {
      const n = (JSON.parse(String(init?.body)) as unknown[]).length;
      return Response.json({ data: Array.from({ length: n }, (_, k) => (n === 50 && k === 49 ? { status: "error", details: { error: "DeviceNotRegistered" } } : { status: "ok" })) });
    }
    return new Response(null, { status: 204 });
  }) as typeof fetch;
  const r2 = await handlePush(req(ok, "s3cret"), env);
  assert.deepEqual(await r2.json(), { sent: 249, removed: 1 });
  const sizes = calls.filter((c) => c.url.startsWith("https://exp.host")).map((c) => (JSON.parse(String(c.init?.body)) as unknown[]).length);
  assert.deepEqual(sizes, [100, 100, 50]);
  assert.ok(decodeURIComponent(calls.at(-1)!.url).includes('"T\\"\\\\x"'), "quote and backslash escaped");
  globalThis.fetch = prev;
  console.log("push ok");
})();

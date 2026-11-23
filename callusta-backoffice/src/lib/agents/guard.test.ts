// Run: npx tsx src/lib/agents/guard.test.ts
import assert from "node:assert/strict";
import { checkGuard, budgetLeft } from "./guard";

const h = (token?: string) => new Headers(token ? { "x-agents-token": token } : {});
const on = { AGENTS_ENABLED: "true", AGENTS_DEMO_TOKEN: "secret-token", NODE_ENV: "development" } as unknown as NodeJS.ProcessEnv;

assert.deepEqual(checkGuard(h("secret-token"), { NODE_ENV: "development" } as unknown as NodeJS.ProcessEnv), { ok: false, status: 503, reason: "disabled" });
assert.deepEqual(checkGuard(h("secret-token"), { ...on, NODE_ENV: "production" }), { ok: false, status: 503, reason: "production" });
assert.equal((checkGuard(h(), on) as { status: number }).status, 401);
assert.equal((checkGuard(h("wrong"), on) as { status: number }).status, 401);
assert.equal((checkGuard(h("secret-token"), { ...on, AGENTS_DEMO_TOKEN: "" }) as { status: number }).status, 401);
assert.deepEqual(checkGuard(h("secret-token"), on), { ok: true });

assert.equal(budgetLeft(4.99, { AGENT_DAILY_BUDGET_USD: "5" } as unknown as NodeJS.ProcessEnv), true);
assert.equal(budgetLeft(5, { AGENT_DAILY_BUDGET_USD: "5" } as unknown as NodeJS.ProcessEnv), false);
assert.equal(budgetLeft(1.99, {} as unknown as NodeJS.ProcessEnv), true);
assert.equal(budgetLeft(2, {} as unknown as NodeJS.ProcessEnv), false);
console.log("guard: all passed");

// Run: npx tsx src/lib/agents/runLog.test.ts
import assert from "node:assert/strict";
import { logRun, setDecision, spentTodayUsd, costUsd, _runs } from "./runLog";

const base = {
  agent: "intake" as const, userId: null, jobId: null, inputKind: "text" as const,
  transcript: "x", language: "tr", model: "m", outputJson: null, flags: [],
  latencyMs: 1, inputTokens: 1, outputTokens: 1, status: "ok" as const,
};

const r = logRun({ ...base, costUsd: 0.5 });
assert.ok(r.id);
assert.equal(r.humanDecision, null);
assert.equal(setDecision("nope", "confirmed"), false);
assert.equal(setDecision(r.id, "edited"), true);
assert.equal(_runs.find((x) => x.id === r.id)!.humanDecision, "edited");

// yesterday's run is not counted; 91-day-old run is pruned on next logRun
const now = new Date();
_runs.push({ ...base, costUsd: 9, id: "old1", humanDecision: null, createdAt: new Date(now.getTime() - 86400_000 * 1.5) });
_runs.push({ ...base, costUsd: 9, id: "old91", humanDecision: null, createdAt: new Date(now.getTime() - 86400_000 * 91) });
logRun({ ...base, costUsd: 0.25 });
assert.equal(spentTodayUsd(now), 0.75);
assert.equal(_runs.some((x) => x.id === "old91"), false);
assert.equal(_runs.some((x) => x.id === "old1"), true);

assert.equal(costUsd("unknown-model", 1000, 1000), 0);
assert.ok(costUsd("gpt-4.1-mini", 1_000_000, 0) > 0);
console.log("runLog: all passed");

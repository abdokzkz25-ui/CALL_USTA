import assert from "node:assert/strict";
import { db } from "@/lib/demo/db";
import { createInvite, getFleetData } from "./fleet";

async function main() {
  const first = await getFleetData("demo-fleet");
  const second = await getFleetData("demo-fleet-2");
  const firstJobIds = new Set(first.jobs.map((job) => job.id));
  const secondJobIds = new Set(second.jobs.map((job) => job.id));

  assert.ok(first.jobs.length > 0);
  assert.ok(second.jobs.length > 0);
  assert.ok(first.quotes.every((quote) => firstJobIds.has(quote.job_id)));
  assert.ok(second.quotes.every((quote) => secondJobIds.has(quote.job_id)));
  assert.ok(!("demo-other-driver" in first.names));
  assert.ok(!("demo-fleet-driver" in second.names));

  const previousDemoFlag = process.env.NEXT_PUBLIC_DEMO;
  const invitesBefore = db.fleet_invites.length;
  process.env.NEXT_PUBLIC_DEMO = "1";
  try {
    assert.deepEqual((await getFleetData("demo-fleet")).invites, []);
    await assert.rejects(() => createInvite("demo-fleet"), /disabled in the public demo/);
    assert.equal(db.fleet_invites.length, invitesBefore);
  } finally {
    if (previousDemoFlag === undefined) delete process.env.NEXT_PUBLIC_DEMO;
    else process.env.NEXT_PUBLIC_DEMO = previousDemoFlag;
  }

  console.log("fleet demo isolation ok");
}

void main();

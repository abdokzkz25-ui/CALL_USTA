// Run: npx tsx src/lib/publicPaths.test.ts
import assert from "node:assert/strict";
import { isPublicPath } from "./publicPaths";

assert.ok(isPublicPath("/api/push"), "push webhook must not be redirected to /login");
assert.ok(isPublicPath("/api/agents/chat"));
assert.ok(isPublicPath("/"));
assert.ok(isPublicPath("/fleet-trucks-template.csv"), "signed-out applicants download the CSV template");
assert.ok(!isPublicPath("/fleet"));
assert.ok(!isPublicPath("/api/pushx"), "prefix match is path-segment aware");
assert.ok(!isPublicPath("/dashboard"));
assert.ok(!isPublicPath("/api/other"));
console.log("publicPaths ok");

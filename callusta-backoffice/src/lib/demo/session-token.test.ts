import assert from "node:assert/strict";
import {
  createDemoSessionToken,
  DEMO_SESSION_MAX_AGE_SECONDS,
  readDemoSessionToken,
} from "./session-token";

const secret = "test-session-secret-with-more-than-32-bytes";
const now = 1_800_000_000_000;
const token = createDemoSessionToken("demo-manager", secret, now);

assert.equal(readDemoSessionToken(token, secret, now), "demo-manager");
assert.equal(readDemoSessionToken(token, "a-different-secret-that-is-long-enough", now), null);
assert.equal(readDemoSessionToken(`${token.slice(0, -1)}x`, secret, now), null);
assert.equal(readDemoSessionToken(token, secret, now + DEMO_SESSION_MAX_AGE_SECONDS * 1000), null);
assert.equal(readDemoSessionToken("invalid", secret, now), null);

console.log("demo session token ok");

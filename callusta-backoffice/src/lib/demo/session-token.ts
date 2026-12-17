import { createHmac, timingSafeEqual } from "node:crypto";

export const DEMO_SESSION_MAX_AGE_SECONDS = 8 * 60 * 60;

const LOCAL_DEMO_SECRET = "local-only-demo-session-secret-do-not-deploy";

export function getDemoSessionSecret(): string {
  const secret = process.env.DEMO_SESSION_SECRET;
  if (secret) {
    if (Buffer.byteLength(secret) < 32) {
      throw new Error("DEMO_SESSION_SECRET must be at least 32 bytes.");
    }
    return secret;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("DEMO_SESSION_SECRET is required for production demo sessions.");
  }
  return LOCAL_DEMO_SECRET;
}

export function createDemoSessionToken(userId: string, secret: string, now = Date.now()): string {
  const payload = Buffer.from(JSON.stringify({
    userId,
    expiresAt: now + DEMO_SESSION_MAX_AGE_SECONDS * 1000,
  })).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function readDemoSessionToken(token: string | undefined, secret: string, now = Date.now()): string | null {
  const match = token?.match(/^([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/);
  if (!match) return null;

  const [, payload, signature] = match;
  const expected = createHmac("sha256", secret).update(payload).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  const value: unknown = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  if (!value || typeof value !== "object" || !("userId" in value) || !("expiresAt" in value)) return null;
  if (typeof value.userId !== "string" || value.userId.length === 0) return null;
  if (typeof value.expiresAt !== "number" || !Number.isFinite(value.expiresAt) || value.expiresAt <= now) return null;
  return value.userId;
}

import type { NextConfig } from "next";
import path from "node:path";

const isDev = process.env.NODE_ENV !== "production";

// ponytail: 'unsafe-inline' scripts (Next inline bootstrap) instead of per-request
// nonces; move to nonce + 'strict-dynamic' via proxy.ts when hardening further.
// Map: OpenFreeMap tiles/style/glyphs; MapLibre runs a blob: worker.
// Supabase: REST over https, Realtime over wss. Groq/OpenAI are called server-side only.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https://tiles.openfreemap.org",
  "font-src 'self' data:",
  `connect-src 'self' https://tiles.openfreemap.org https://*.supabase.co wss://*.supabase.co${isDev ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  // No `preload` yet: it is hard to undo. Add it once the production domain is final.
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // No geolocation use in the web app (grep), so it stays off; mic is for voice intake.
  { key: "Permissions-Policy", value: "microphone=(self), camera=(), geolocation=()" },
  { key: "Content-Security-Policy", value: csp },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  // A stray package-lock.json two levels up (unrelated to this project)
  // makes Next.js infer the wrong workspace root — pin it explicitly.
  turbopack: {
    root: path.join(__dirname),
  },
};

export default nextConfig;

import { bindings, defineConfig, defineWorker } from "cf/config";
import { loadEnv } from "vite";

const publicEnv = loadEnv("production", process.cwd(), "NEXT_PUBLIC_");

export default defineConfig({
  accountId: process.env.CLOUDFLARE_ACCOUNT_ID,
  worker: defineWorker({
    name: "call-usta-backoffice",
    entrypoint: "vinext/server/fetch-handler",
    compatibilityDate: "2026-10-25",
    compatibilityFlags: ["nodejs_compat"],
    placement: { region: "aws:eu-central-1" },
    workersDev: true,
    previewUrls: false,
    observability: {
      enabled: true,
      redactQueryString: true,
      logs: { enabled: true, headSamplingRate: 1, invocationLogs: true, persist: true },
      traces: { enabled: true, headSamplingRate: 0.05, persist: true },
    },
    assets: {
      htmlHandling: "none",
      notFoundHandling: "none",
      runWorkerFirst: ["/*", "!/_next/static/*", "!/*/_next/static/*"],
    },
    env: {
      ASSETS: bindings.assets(),
      NEXT_PUBLIC_SITE_URL: bindings.text(publicEnv.NEXT_PUBLIC_SITE_URL ?? ""),
      NEXT_PUBLIC_SUPABASE_URL: bindings.text(publicEnv.NEXT_PUBLIC_SUPABASE_URL ?? ""),
      NEXT_PUBLIC_SUPABASE_ANON_KEY: bindings.text(publicEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? ""),
      SUPABASE_SERVICE_ROLE_KEY: bindings.secret(),
      NEXT_PUBLIC_DEMO: bindings.text("0"),
      AGENTS_ENABLED: bindings.text("false"),
    },
  }),
});

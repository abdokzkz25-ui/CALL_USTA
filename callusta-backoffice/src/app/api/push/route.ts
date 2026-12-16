import { handlePush } from "@/lib/push";

// Shared-secret protected; see docs/runbook.md "Push notifications".
export async function POST(request: Request) {
  return handlePush(request);
}

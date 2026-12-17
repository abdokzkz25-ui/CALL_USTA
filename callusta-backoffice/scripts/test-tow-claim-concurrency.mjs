import { randomBytes, randomUUID } from "node:crypto";

const apiUrl = process.env.API_URL?.replace(/\/$/, "");
const anonKey = process.env.ANON_KEY;
const serviceRoleKey = process.env.SERVICE_ROLE_KEY;

if (!apiUrl || !anonKey || !serviceRoleKey) {
  throw new Error("API_URL, ANON_KEY, and SERVICE_ROLE_KEY are required from the local Supabase stack.");
}

async function request(path, { method = "GET", key = serviceRoleKey, body, bearer = key, prefer } = {}) {
  const response = await fetch(`${apiUrl}${path}`, {
    method,
    headers: {
      apikey: key,
      authorization: `Bearer ${bearer}`,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...(prefer ? { prefer } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const text = await response.text();
  if (!response.ok) {
    throw new Error(`Local Supabase request ${method} ${path} failed with HTTP ${response.status}: ${text.slice(0, 300)}`);
  }
  return text ? JSON.parse(text) : null;
}

const email = `tow-claim-${randomUUID()}@example.test`;
const password = randomBytes(24).toString("base64url");
let ownerId;
let jobId;
let truckId;

try {
  const user = await request("/auth/v1/admin/users", {
    method: "POST",
    body: { email, password, email_confirm: true },
  });
  ownerId = user.id;
  if (!ownerId) throw new Error("Local Auth did not return the temporary test user ID.");

  await request(`/rest/v1/profiles?id=eq.${ownerId}`, {
    method: "PATCH",
    body: { role: "towing_company", role_chosen: true },
    prefer: "return=minimal",
  });
  await request("/rest/v1/towing_company_profiles", {
    method: "POST",
    body: { id: ownerId },
    prefer: "return=minimal",
  });

  const trucks = await request("/rest/v1/tow_trucks", {
    method: "POST",
    body: {
      company_id: ownerId,
      plate: `TEST-${randomBytes(6).toString("hex").toUpperCase()}`,
      truck_type: "flatbed",
      capacity_kg: 12000,
    },
    prefer: "return=representation",
  });
  truckId = trucks[0]?.id;
  if (!truckId) throw new Error("Local Supabase did not return the test truck ID.");

  const jobs = await request("/rest/v1/jobs", {
    method: "POST",
    body: {
      driver_id: ownerId,
      status: "requested",
      description: "Concurrent tow-claim CI test",
      request_type: "tow_only",
      mobility: "immobile",
      released_to_towing_companies: true,
    },
    prefer: "return=representation",
  });
  jobId = jobs[0]?.id;
  if (!jobId) throw new Error("Local Supabase did not return the test job ID.");

  const session = await request("/auth/v1/token?grant_type=password", {
    method: "POST",
    key: anonKey,
    bearer: anonKey,
    body: { email, password },
  });
  if (!session.access_token) throw new Error("Local Auth did not return a user access token.");

  const attempts = await Promise.all(Array.from({ length: 20 }, () =>
    fetch(`${apiUrl}/rest/v1/rpc/rpc_claim_tow`, {
      method: "POST",
      headers: {
        apikey: anonKey,
        authorization: `Bearer ${session.access_token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ p_job_id: jobId, p_truck_id: truckId }),
    }),
  ));
  const winners = attempts.filter((response) => response.ok).length;
  if (winners !== 1) {
    throw new Error(`Expected exactly one successful claimant from 20 concurrent requests; got ${winners}.`);
  }
  const unexpectedStatuses = attempts
    .filter((response) => !response.ok && response.status !== 400)
    .map((response) => response.status);
  if (unexpectedStatuses.length > 0) {
    throw new Error(`Expected losing claims to return HTTP 400; received ${unexpectedStatuses.join(", ")}.`);
  }

  const claimed = await request(`/rest/v1/jobs?id=eq.${jobId}&select=towing_company_id,tow_truck_id`);
  if (claimed.length !== 1 || claimed[0].towing_company_id !== ownerId || claimed[0].tow_truck_id !== truckId) {
    throw new Error("Concurrent claim left an inconsistent job assignment.");
  }
  console.log("Concurrent tow claim: exactly 1 winner from 20 requests.");
} finally {
  if (jobId) {
    await request(`/rest/v1/jobs?id=eq.${jobId}`, { method: "DELETE", prefer: "return=minimal" });
  }
  if (ownerId) {
    await request(`/rest/v1/towing_company_profiles?id=eq.${ownerId}`, { method: "DELETE", prefer: "return=minimal" });
    await request(`/auth/v1/admin/users/${ownerId}`, { method: "DELETE" });
  }
}

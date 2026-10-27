"use server";

import { redirect } from "next/navigation";
import { db, newId } from "@/lib/demo/db";
import { getProfile } from "@/lib/auth/profile";

// In-memory version of migration 0023's create_fleet_self_serve(): creates
// the fleet and promotes the caller to its fleet_manager in one step.
export async function createFleet(_prevState: { error: string | null }, formData: FormData) {
  const profile = await getProfile();
  const row = db.profiles.find((p) => p.id === profile?.id);
  if (!row) return { error: "Oturum açılmamış." };
  if (row.fleet_id) return { error: "Bu hesap zaten bir filoya bağlı." };

  const name = String(formData.get("name") ?? "").trim();
  const billingName = String(formData.get("billing_contact_name") ?? "").trim();
  const billingEmail = String(formData.get("billing_contact_email") ?? "").trim();
  const paymentMethodId = String(formData.get("payment_method_id") ?? "");
  if (!name || !billingName || !billingEmail || !paymentMethodId) {
    return { error: "Lütfen tüm zorunlu alanları doldurun." };
  }

  const fleetId = newId("fleet");
  db.fleets.push({
    id: fleetId,
    name,
    tax_number: String(formData.get("tax_number") ?? "").trim() || null,
    billing_contact_name: billingName,
    billing_contact_email: billingEmail,
    payment_method_id: paymentMethodId,
    approval_threshold: 5000,
    net_terms_days: 30,
    status: "pending",
  });
  row.role = "fleet_manager";
  row.fleet_id = fleetId;

  redirect("/fleet");
}

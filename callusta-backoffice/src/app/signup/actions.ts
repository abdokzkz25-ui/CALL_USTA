"use server";

import { db, newId } from "@/lib/demo/db";

// New accounts land as a plain 'driver' row. Becoming a fleet_manager is a
// second, separate step (see src/app/create-fleet), not something this
// signup grants directly.
export async function signUp(
  _prevState: { error: string | null; success: boolean },
  formData: FormData
) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (db.profiles.some((p) => p.email.toLowerCase() === email.toLowerCase())) {
    return { error: "Bu e-posta adresiyle kayıtlı bir hesap zaten var.", success: false };
  }
  db.profiles.push({ id: newId("user"), email, password, role: "driver", full_name: null, fleet_id: null });

  return { error: null, success: true };
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth/profile";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const roles = ["driver", "mechanic", "towing_company", "fleet_manager", "support_agent", "admin"] as const;

export async function updateUser(formData: FormData) {
  const actor = await getProfile();
  if (!actor || actor.role !== "admin" || actor.account_status !== "active") redirect("/login");
  if (!isSupabaseConfigured()) redirect("/admin/users?result=unavailable");

  const target = formData.get("target_id");
  const role = formData.get("role");
  const status = formData.get("account_status");
  const reason = formData.get("reason");
  if (typeof target !== "string" || !/^[0-9a-f-]{36}$/i.test(target)
      || typeof role !== "string" || !roles.includes(role as (typeof roles)[number])
      || (status !== "active" && status !== "suspended")
      || typeof reason !== "string" || !reason.trim() || reason.trim().length > 500) {
    redirect("/admin/users?result=invalid");
  }

  const { error } = await (await createClient()).rpc("admin_update_user", {
    p_target_id: target,
    p_role: role,
    p_account_status: status,
    p_reason: reason.trim(),
  });
  if (error) {
    console.error("admin user update failed", error.code);
    redirect(`/admin/users?result=${error.code === "23514" ? "last-admin" : "failed"}`);
  }
  revalidatePath("/admin/users");
  revalidatePath("/admin");
  redirect("/admin/users?result=saved");
}

export async function removeUser(formData: FormData) {
  const actor = await getProfile();
  if (!actor || actor.role !== "admin" || actor.account_status !== "active") redirect("/login");
  if (!isSupabaseConfigured()) redirect("/admin/users?result=unavailable");

  const target = formData.get("target_id");
  const confirmation = formData.get("confirmation");
  const reason = formData.get("reason");
  if (typeof target !== "string" || !/^[0-9a-f-]{36}$/i.test(target) || target === actor.id
      || typeof confirmation !== "string" || typeof reason !== "string"
      || !reason.trim() || reason.trim().length > 500) redirect("/admin/users?result=invalid");

  let adminClient;
  try {
    adminClient = createSupabaseAdminClient();
  } catch {
    redirect("/admin/users?result=auth-admin-unavailable");
  }

  const supabase = await createClient();
  const { data: targetProfile, error: profileError } = await supabase
    .from("profiles").select("email").eq("id", target).maybeSingle();
  if (profileError || !targetProfile) redirect("/admin/users?result=failed");
  const expectedConfirmation = targetProfile.email || "REMOVE";
  if (confirmation !== expectedConfirmation) redirect("/admin/users?result=confirmation");

  const { data: outcome, error: prepareError } = await supabase.rpc("admin_prepare_user_removal", {
    p_target_id: target,
    p_reason: reason.trim(),
  });
  if (prepareError) {
    console.error("admin user removal preparation failed", prepareError.code);
    redirect(`/admin/users?result=${prepareError.code === "23514" ? "last-admin" : "failed"}`);
  }

  const mode = (outcome as { mode?: string } | null)?.mode;
  if (mode === "anonymize") {
    const fakeEmail = `removed+${target}@privacy.invalid`;
    const { error } = await adminClient.auth.admin.updateUserById(target, {
      email: fakeEmail,
      phone: "",
      user_metadata: { account_removed: true },
      ban_duration: "876000h",
    });
    if (error) {
      console.error("anonymized account auth lock failed", error.status);
      revalidatePath("/admin/users");
      redirect("/admin/users?result=auth-lock-failed");
    }
    revalidatePath("/admin/users");
    redirect("/admin/users?result=anonymized");
  }
  if (mode !== "delete") redirect("/admin/users?result=failed");

  const { error: deleteError } = await adminClient.auth.admin.deleteUser(target);
  const { error: auditError } = await supabase.rpc("admin_record_user_removal_result", {
    p_target_id: target,
    p_success: !deleteError,
    p_reason: deleteError ? `Auth deletion failed (${deleteError.status ?? "unknown"}).` : "Auth user and unlinked profile deleted.",
  });
  if (deleteError) {
    console.error("admin auth user deletion failed", deleteError.status);
    redirect("/admin/users?result=delete-failed");
  }
  if (auditError) console.error("admin deletion audit completion failed", auditError.code);
  revalidatePath("/admin/users");
  redirect("/admin/users?result=deleted");
}

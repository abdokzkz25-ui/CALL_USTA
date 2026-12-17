"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getProfile } from "@/lib/auth/profile";
import { createClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function reviewFleet(formData: FormData) {
  const profile = await getProfile();
  if (!profile || !["admin", "support_agent"].includes(profile.role)) redirect("/login");
  if (!isSupabaseConfigured()) redirect("/admin/applications?result=unavailable");

  const id = formData.get("fleet_id");
  const decision = formData.get("decision");
  const note = formData.get("review_note");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/applications?result=invalid");
  if (decision !== "approved" && decision !== "blocked") redirect("/admin/applications?result=invalid");
  if (typeof note !== "string" || note.length > 500 || (decision === "blocked" && !note.trim())) {
    redirect("/admin/applications?result=note-required");
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("fleets")
    .update({ status: decision, reviewed_by: profile.id, reviewed_at: new Date().toISOString(), review_note: note.trim() || null })
    .eq("id", id)
    .eq("status", "pending")
    .select("id")
    .maybeSingle();

  if (error) {
    console.error("fleet review failed", error.code);
    redirect("/admin/applications?result=failed");
  }
  if (!data) redirect("/admin/applications?result=already-reviewed");

  revalidatePath("/admin/applications");
  revalidatePath("/fleet");
  redirect(`/admin/applications?result=${decision}`);
}

export async function reviewFleetApplication(formData: FormData) {
  const profile = await getProfile();
  if (!profile || !["admin", "support_agent"].includes(profile.role)) redirect("/login");
  if (!isSupabaseConfigured()) redirect("/admin/applications?result=unavailable");

  const id = formData.get("request_id");
  const decision = formData.get("decision");
  const reason = formData.get("review_note");
  if (typeof id !== "string" || !/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/applications?result=invalid");
  if (decision !== "approved" && decision !== "blocked") redirect("/admin/applications?result=invalid");
  if (typeof reason !== "string" || reason.length > 500 || (decision === "blocked" && !reason.trim())) {
    redirect("/admin/applications?result=note-required");
  }

  const { error } = await (await createClient()).rpc("admin_review_fleet_request", {
    p_request_id: id,
    p_decision: decision,
    p_reason: reason.trim(),
  });
  if (error) {
    console.error("fleet application review failed", error.code);
    const known: Record<string, string> = { UC001: "unconfirmed", P0002: "already-reviewed", "23505": "duplicate-plate" };
    redirect(`/admin/applications?result=${known[error.code] ?? "failed"}`);
  }

  revalidatePath("/admin/applications");
  revalidatePath("/fleet");
  redirect(`/admin/applications?result=${decision}`);
}

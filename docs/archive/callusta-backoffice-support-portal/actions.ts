"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

// RLS already scopes all of this to support_agent/admin ("support_tickets:
// support/admin full access", 0001) — these are just the UI actions.

export async function assignTicketToMe(ticketId: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return;
  await supabase.from("support_tickets").update({ assigned_agent_id: user.id, status: "in_progress" }).eq("id", ticketId);
  revalidatePath("/support");
}

export async function setTicketStatus(ticketId: string, status: "open" | "in_progress" | "resolved" | "closed") {
  const supabase = await createClient();
  await supabase.from("support_tickets").update({ status }).eq("id", ticketId);
  revalidatePath("/support");
}

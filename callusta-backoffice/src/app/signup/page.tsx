import { notFound } from "next/navigation";
import { isPublicDemoBuild, isSupabaseConfigured } from "@/lib/supabase/config";
import { getLang } from "../get-lang";
import { SignupForm } from "./SignupForm";

export default async function SignupPage() {
  if (isPublicDemoBuild() || !isSupabaseConfigured()) notFound();
  return <SignupForm lang={await getLang()} />;
}

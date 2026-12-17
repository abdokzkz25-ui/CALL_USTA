import { getLang } from "../get-lang";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { LoginForm } from "./LoginForm";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <LoginForm lang={await getLang()} live={isSupabaseConfigured()} oauthError={Boolean(error) && error !== "account-suspended"} suspended={error === "account-suspended"} />;
}

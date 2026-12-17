import assert from "node:assert/strict";
import { db } from "@/lib/demo/db";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { submitAccountRequest } from "./accounts";

async function main() {
  const previousDemoFlag = process.env.NEXT_PUBLIC_DEMO;
  const previousSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousSupabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  process.env.NEXT_PUBLIC_DEMO = "1";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://not-used.example";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "not-used";

  try {
    assert.equal(isSupabaseConfigured(), false);
    const leadsBefore = db.leads.length;
    const accepted = await submitAccountRequest({
      type: "filo",
      name: "Synthetic Visitor",
      phone: "05000000000",
      company: "Synthetic Fleet",
      extra: "2",
    });
    assert.equal(accepted, false);
    assert.equal(db.leads.length, leadsBefore);
  } finally {
    if (previousDemoFlag === undefined) delete process.env.NEXT_PUBLIC_DEMO;
    else process.env.NEXT_PUBLIC_DEMO = previousDemoFlag;
    if (previousSupabaseUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousSupabaseUrl;
    if (previousSupabaseKey === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = previousSupabaseKey;
  }

  console.log("public demo account requests blocked");
}

void main();

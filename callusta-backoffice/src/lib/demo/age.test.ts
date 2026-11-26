// Run: npx tsx --tsconfig tsconfig.json src/lib/demo/age.test.ts — demo trucks must not go stale while the server runs.
import { db, demoAge, SEEDED_AT } from "@/lib/demo/db";
const later = SEEDED_AT + 3 * 3600_000; // server running 3 h
const ages = db.trucks.map((t) => Math.round(demoAge(t.last_seen_at, later) / 60000));
const stale = ages.filter((m) => m > 15).length;
console.log("trucks", ages.length, "stale after 3h", stale, "sample", ages.slice(0, 8));
if (stale > 4) throw new Error("seeded trucks went stale");
if (Math.round(demoAge(new Date(later - 2 * 60000).toISOString(), later) / 60000) !== 2) throw new Error("live update age wrong");
console.log("ok");

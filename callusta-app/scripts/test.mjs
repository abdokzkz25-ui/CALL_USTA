// Runs every src/**/*.test.ts plus scripts/test-*.mjs; stops at the first failure.
import { readdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { join } from "node:path";

const walk = (d) =>
  readdirSync(d, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(d, e.name)) : e.name.endsWith(".test.ts") ? [join(d, e.name)] : [],
  );
const scripts = readdirSync("scripts").filter((f) => /^test-.*\.mjs$/.test(f)).map((f) => join("scripts", f));

for (const f of [...walk("src"), ...scripts].sort()) {
  console.log(`> ${f}`);
  const r = spawnSync("npx", ["tsx", f], { stdio: "inherit", shell: true });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

// Intake evaluation (agents spec §7). Compares models on the same notes.
// Run: npx tsx --env-file=.env.local scripts/eval-intake.ts --models openai/gpt-oss-120b,openai/gpt-oss-20b
// Fixtures: eval/intake/*.json = { text | audioPath, language, durationSec?,
//   expected: { category, canMove, serviceType, safetyFlags } }
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runIntake } from "../src/lib/agents/intake";
import { transcribe } from "../src/lib/agents/transcribe";
import { costUsd } from "../src/lib/agents/runLog";

type Fixture = {
  text?: string; audioPath?: string; language: string; durationSec?: number;
  expected: { category: string | null; canMove: string; serviceType: string; safetyFlags: string[] };
};

const dir = join(dirname(fileURLToPath(import.meta.url)), "..", "eval", "intake");
const fixtures = readdirSync(dir).filter((f) => f.endsWith(".json")).map((f) => ({ name: f, ...(JSON.parse(readFileSync(join(dir, f), "utf8")) as Fixture) }));
const arg = process.argv.indexOf("--models");
const models = arg > 0 ? process.argv[arg + 1].split(",") : [process.env.LLM_MODEL ?? process.env.AGENT_MODEL_INTAKE ?? "gpt-4.1-mini"];
const CRITICAL = ["injury", "fire_smoke"];

async function main() {
  // Transcribe once, reuse for every model.
  const texts: string[] = [];
  for (const f of fixtures) {
    if (f.text) texts.push(f.text);
    else {
      const audio = new Blob([readFileSync(join(dir, f.audioPath!))]);
      texts.push((await transcribe(audio, { hintLanguage: f.language, durationSec: f.durationSec ?? 30 })).text);
    }
  }

  const rows: string[] = [];
  for (const model of models) {
    process.env.LLM_MODEL = model;
    process.env.AGENT_MODEL_INTAKE = model;
    let catOk = 0, critExpected = 0, critHit = 0, cost = 0;
    const lat: number[] = [];
    for (const [i, f] of fixtures.entries()) {
      const t0 = Date.now();
      try {
        const r = await runIntake({ text: texts[i], language: f.language });
        lat.push(Date.now() - t0);
        cost += costUsd(r.model, r.usage.in, r.usage.out);
        if (r.draft.category === f.expected.category) catOk++;
        else console.log(`  [${model}] ${f.name}: category ${r.draft.category} ≠ ${f.expected.category}`);
        for (const c of CRITICAL.filter((c) => f.expected.safetyFlags.includes(c))) {
          critExpected++;
          if (r.draft.safetyFlags.includes(c as never)) critHit++;
          else console.log(`  [${model}] ${f.name}: MISSED ${c}`);
        }
      } catch (e) {
        lat.push(Date.now() - t0);
        console.log(`  [${model}] ${f.name}: ERROR ${(e as Error).message}`);
      }
    }
    lat.sort((a, b) => a - b);
    const median = lat[Math.floor(lat.length / 2)] ?? 0;
    const recall = critExpected ? `${Math.round((100 * critHit) / critExpected)}%` : "n/a";
    rows.push(`${model.padEnd(28)} category ${Math.round((100 * catOk) / fixtures.length)}%  safety-recall ${recall}  median ${median}ms  cost $${cost.toFixed(5)}`);
  }
  console.log(`\n${fixtures.length} fixtures. Pass bar: category ≥85%, safety recall 100%, median ≤8000ms.`);
  rows.forEach((r) => console.log(r));
}
main();

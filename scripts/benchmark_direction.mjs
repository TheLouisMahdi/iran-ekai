import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import model from "../deploy/cloudflare/prediction-models.json" with { type:"json" };
import { horizons, readSeries, targets } from "../deploy/cloudflare/prediction-core.mjs";
import { directionValidation } from "../deploy/cloudflare/direction-model.mjs";

const [input, output] = process.argv.slice(2);
if (!input || !output) throw Error("Provide the verified capture directory and the output path.");
const artifact = { version:"rolling-up-365-v1", source_model:model.version, results:{} };
for (const target of targets) {
  const raw = await readFile(join(input,target + ".json"));
  const source = model.sources[target];
  if (createHash("sha256").update(raw).digest("hex") !== source.sha256) throw Error("Unexpected capture hash for " + target);
  const { prices } = readSeries(JSON.parse(raw), target, Date.parse(source.retrieved));
  artifact.results[target] = Object.fromEntries(horizons.map(h => [h, directionValidation(prices, h)]));
}
await writeFile(output, JSON.stringify(artifact, null, 2) + "\n");
console.table(Object.entries(artifact.results).flatMap(([target, rows]) =>
  Object.entries(rows).map(([h, row]) => ({ target, h, ...row }))));

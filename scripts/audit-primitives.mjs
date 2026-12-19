import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../src/functions.ts", import.meta.url), "utf8");
const checks = [
  ["01 durable steps", "step.run("], ["02 fail fast", "NonRetriableError"],
  ["03 invoke", "step.invoke("], ["04 waitForEvent", "step.waitForEvent("],
  ["05 sleepUntil+cancelOn", "step.sleepUntil("], ["05b cancelOn", "cancelOn:"],
  ["06 concurrency", "concurrency:"], ["07 throttle", "throttle:"],
  ["08 debounce", "debounce:"], ["09 fan-out sendEvent", "step.sendEvent("],
  ["10 priority", "priority:"], ["11 batchEvents", "batchEvents:"],
  ["12 experiment", "group.experiment("], ["12 score", "step.score("],
  ["12 deferred scorer", "createScorer("],
];
let failed = 0;
for (const [name, token] of checks) {
  const ok = src.includes(token);
  console.log(`${ok ? "PASS" : "FAIL"} ${name} (${token})`);
  if (!ok) failed++;
}
process.exit(failed ? 1 : 0);

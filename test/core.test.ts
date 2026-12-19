import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  composeGreeting,
  fanOutDeliveries,
  moderate,
  renderPosterSvg,
  scoreGreeting,
} from "../src/core.js";

const req = {
  greetingId: "g1",
  villageId: "wates",
  villageName: "Wates Village",
  message: "Village office opens at 08:00.",
};

test("moderation fails fast on empty, long and banned greetings", () => {
  assert.equal(moderate("").ok, false);
  assert.equal(moderate("x".repeat(281)).ok, false);
  assert.equal(moderate("send your seed phrase").ok, false);
  assert.equal(moderate(req.message).ok, true);
});

test("experiment variants both produce a sendable greeting", () => {
  assert.match(composeGreeting("classic", req), /^Good morning, Wates Village\./);
  assert.match(composeGreeting("warm", req), /Morning, neighbours/);
});

test("fan-out defaults to 19 unique RT heads and dedupes", () => {
  const all = fanOutDeliveries(req, "hi");
  assert.equal(all.length, 19);
  assert.equal(new Set(all.map((d) => d.to)).size, 19);
  assert.equal(fanOutDeliveries({ ...req, recipients: ["RT 1", "RT 1"] }, "hi").length, 1);
});

test("poster escapes HTML and score enforces one-poster length", () => {
  const svg = renderPosterSvg("<script>alert(1)</script>", "Wates");
  assert.doesNotMatch(svg, /<script>/);
  assert.equal(scoreGreeting("short").value, true);
  assert.equal(scoreGreeting("x".repeat(281)).value, false);
});

test("all twelve primitives are present in the workflow source", () => {
  const src = readFileSync(new URL("../src/functions.ts", import.meta.url), "utf8");
  const primitives: Record<string, string> = {
    "1 durable steps": "step.run(",
    "2 fail fast": "NonRetriableError",
    "3 invoke": "step.invoke(",
    "4 wait for human": "step.waitForEvent(",
    "5 sleep + cancel": "step.sleepUntil(",
    "5b cancelOn": "cancelOn:",
    "6 concurrency": "concurrency:",
    "7 throttle": "throttle:",
    "8 debounce": "debounce:",
    "9 fan-out": "step.sendEvent(",
    "10 priority": "priority:",
    "11 batch": "batchEvents:",
    "12 experiment": "group.experiment(",
    "12b score": "step.score(",
    "12c deferred scorer": "createScorer(",
  };
  for (const [name, token] of Object.entries(primitives)) {
    assert.ok(src.includes(token), `missing primitive ${name} (${token})`);
  }
});

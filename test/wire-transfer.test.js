"use strict";

// Guards the international wire-transfer question against a stale hardcoded USD
// figure. The reporting trigger is the 1,000,000 yen amount; any fixed dollar
// equivalent drifts with the exchange rate. The old "approximately $7,000"
// implied ~143 JPY/USD and overstated the threshold by ~13% at 2025/2026 rates.
// https://www.nta.go.jp/taxes/tetsuzuki/shinsei/annai/hotei/23100064.htm

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ctx = {};
vm.createContext(ctx);
vm.runInContext(
  fs.readFileSync(path.join(__dirname, "..", "data", "questions.js"), "utf8"),
  ctx,
  { filename: "data/questions.js" }
);
const { QUESTIONS } = vm.runInContext("({ QUESTIONS })", ctx);

test("wire-transfer question anchors on the yen threshold", () => {
  const q = QUESTIONS.find((x) => x.id === "wire_transfer");
  assert.ok(q, "wire_transfer question is missing");
  assert.ok(/1 million yen/i.test(q.text), "should state the 1 million yen threshold");
});

test("wire-transfer question does not hardcode the stale $7,000 figure", () => {
  const q = QUESTIONS.find((x) => x.id === "wire_transfer");
  const text = q.text + " " + (q.hint || "");
  assert.ok(!/\$7,?000/.test(text), 'should not present a fixed "$7,000" equivalent');
});

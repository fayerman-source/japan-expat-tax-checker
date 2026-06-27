"use strict";

// Guards the FATCA Form 8938 reporting thresholds for taxpayers living abroad.
//
// For a US taxpayer whose tax home is abroad, Form 8938 must be filed if
// specified foreign financial assets exceed: single $200,000 last day / $300,000
// any time; MFJ $400,000 last day / $600,000 any time. The question previously
// listed only the last-day figures, so a taxpayer who peaked above $300k/$600k
// mid-year but dipped below $200k/$400k by year-end would wrongly conclude no
// filing was required.
// https://www.irs.gov/businesses/corporations/do-i-need-to-file-form-8938-statement-of-specified-foreign-financial-assets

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

test("Form 8938 question states the 'any time during the year' thresholds", () => {
  const q = QUESTIONS.find((x) => x.id === "foreign_assets");
  assert.ok(q, "foreign_assets question is missing");
  const text = q.text + " " + (q.hint || "");
  for (const amount of ["$200,000", "$400,000", "$300,000", "$600,000"]) {
    assert.ok(text.includes(amount), "Form 8938 question is missing threshold " + amount);
  }
});

test("Form 8938 question notes the thresholds are the living-abroad set", () => {
  const q = QUESTIONS.find((x) => x.id === "foreign_assets");
  const text = (q.text + " " + (q.hint || "")).toLowerCase();
  assert.ok(text.includes("abroad"), "should clarify these are the living-abroad thresholds");
});

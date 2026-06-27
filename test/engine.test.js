"use strict";

// Regression tests for the tax decision engine.
//
// The data files (data/questions.js, data/results.js) define browser globals
// (QUESTIONS, FILING_ITEMS, evaluateAnswers) rather than module exports, so we
// load them into a VM context and read the bindings out.
//
// Run with:  node --test test/*.test.js

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const ROOT = path.join(__dirname, "..");
const ctx = {};
vm.createContext(ctx);
for (const f of ["data/questions.js", "data/results.js"]) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), ctx, { filename: f });
}
const { QUESTIONS, FILING_ITEMS, evaluateAnswers } =
  vm.runInContext("({ QUESTIONS, FILING_ITEMS, evaluateAnswers })", ctx);

// Enumerate every answer combination reachable through the showIf gating, so
// structural assertions cover the whole decision tree rather than a sample.
function allReachableAnswerSets() {
  let paths = [{}];
  for (const q of QUESTIONS) {
    const next = [];
    for (const a of paths) {
      if (q.showIf && !q.showIf(a)) {
        next.push(a); // question hidden on this path -> stays unanswered
        continue;
      }
      for (const opt of q.options) next.push(Object.assign({}, a, { [q.id]: opt.value }));
    }
    paths = next;
  }
  return paths;
}

const REACHABLE = allReachableAnswerSets();

test("every emitted checklist key exists in FILING_ITEMS", () => {
  const orphans = new Set();
  for (const a of REACHABLE) {
    for (const key of evaluateAnswers(a)) {
      if (!FILING_ITEMS[key]) orphans.add(key);
    }
  }
  assert.deepEqual([...orphans], [], "evaluateAnswers emitted keys with no FILING_ITEMS entry");
});

test("every defined FILING_ITEM is reachable from some answer set", () => {
  const emitted = new Set();
  for (const a of REACHABLE) for (const k of evaluateAnswers(a)) emitted.add(k);
  const dead = Object.keys(FILING_ITEMS).filter((k) => !emitted.has(k));
  assert.deepEqual(dead, [], "FILING_ITEMS entries that no answer set can produce (dead content)");
});

test("evaluateAnswers never returns an empty list", () => {
  for (const a of REACHABLE) {
    assert.ok(evaluateAnswers(a).length >= 1, "empty result for " + JSON.stringify(a));
  }
});

test("every FILING_ITEM links to an official government domain over https", () => {
  const OFFICIAL = ["irs.gov", "fincen.gov", "treasury.gov", "ssa.gov", "nta.go.jp"];
  for (const [key, item] of Object.entries(FILING_ITEMS)) {
    assert.ok(item.link.startsWith("https://"), key + " link is not https: " + item.link);
    assert.ok(
      OFFICIAL.some((d) => item.link.includes(d)),
      key + " link is not on an official domain: " + item.link
    );
  }
});

// Canonical scenario table: answers -> exact expected checklist. Guards the core
// mapping logic against regressions.
const SCENARIOS = [
  {
    name: "non-US person gets the not-applicable result",
    answers: { nationality: "other" },
    expect: ["not_applicable"],
  },
  {
    name: "US citizen with nothing flagged -> not_applicable",
    answers: {
      nationality: "us_citizen", foreign_accounts: "no", foreign_assets: "no",
      rsu: "no", nisa_ideco: "no", dual_income: "no", wire_transfer: "no",
    },
    expect: ["not_applicable"],
  },
  {
    name: "US person with a reportable foreign account -> FBAR",
    answers: {
      nationality: "us_citizen", foreign_accounts: "yes", foreign_assets: "no",
      rsu: "no", nisa_ideco: "no", dual_income: "no", wire_transfer: "no",
    },
    expect: ["fbar"],
  },
  {
    name: "every trigger on -> full checklist in declared order",
    answers: {
      nationality: "us_citizen", foreign_accounts: "yes", foreign_assets: "yes",
      rsu: "both", nisa_ideco: "both", dual_income: "yes", wire_transfer: "regular",
    },
    expect: ["fbar", "fatca", "rsu_tax", "nisa_warning", "ftc", "wire_report"],
  },
  {
    name: '"unsure" answers are treated conservatively (flag the filing)',
    answers: {
      nationality: "green_card", foreign_accounts: "unsure", foreign_assets: "unsure",
      rsu: "no", nisa_ideco: "no", dual_income: "unsure", wire_transfer: "no",
    },
    expect: ["fbar", "fatca", "ftc"],
  },
];

for (const s of SCENARIOS) {
  test("scenario: " + s.name, () => {
    // Array.from() rehomes the VM-realm array into this realm so deepEqual's
    // prototype check passes (the data files run in a separate vm context).
    assert.deepEqual(Array.from(evaluateAnswers(s.answers)), s.expect);
  });
}

"use strict";

// Guards the FBAR (FinCEN Form 114) account-scope wording.
//
// FBAR covers financial accounts located OUTSIDE THE UNITED STATES. For a US
// person living in Japan, their Japanese accounts are foreign accounts and ARE
// reportable. Framing the question around accounts "outside Japan" inverts the
// rule and tells users to exclude exactly the accounts they must report.
// https://www.irs.gov/businesses/small-businesses-self-employed/report-of-foreign-bank-and-financial-accounts-fbar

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

test("FBAR question scopes accounts to outside the United States", () => {
  const q = QUESTIONS.find((x) => x.id === "foreign_accounts");
  assert.ok(q, "foreign_accounts question is missing");
  const text = (q.text + " " + (q.hint || "")).toLowerCase();
  assert.ok(
    text.includes("outside the united states") || text.includes("outside the us"),
    "FBAR question should frame scope as accounts outside the United States"
  );
});

test('FBAR question does not regress to the inverted "outside Japan" scope', () => {
  const q = QUESTIONS.find((x) => x.id === "foreign_accounts");
  const text = (q.text + " " + (q.hint || "")).toLowerCase();
  assert.ok(!/outside japan/.test(text), 'FBAR scope must not be framed as "outside Japan"');
});

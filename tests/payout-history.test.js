import test from "node:test";
import assert from "node:assert/strict";
import react from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PayoutHistory } from "../release/payoutHistory.mjs";
const render = data => renderToStaticMarkup(react.createElement(PayoutHistory, { react, data }));
test("payout history never renders unrelated audit data or approval actions", () => {
  const rows = [{ payoutId:"PAYOUT-EXAMPLE", method:"UPI", recordedStatus:"PAID", accountId:"TEST",
    incidentReview:true, requestedAmountUsd:450, settlementAmount:39500, settlementCurrency:"INR",
    verification:"ADMIN_ENTRY_ONLY", events:[{action:"PAYOUT_APPROVE",at:"2026-12-17T17:08:45Z"}],
    providerReference:"private", destination:{upiId:"sensitive"} }];
  assert.doesNotMatch(render({rows}),/PAYOUT-EXAMPLE/);
  const html = render({ view:"payout-history",readOnly:true,rows,pagination:{total:1} });
  for (const word of ["PAYOUT-EXAMPLE","Incident review","unverified","No personal signature on file",
    "Audit timeline","APPROVE","17:08:45 UTC"]) assert.ok(html.includes(word),word);
  assert.doesNotMatch(html,/<button|<form|private|sensitive|<input/);
});

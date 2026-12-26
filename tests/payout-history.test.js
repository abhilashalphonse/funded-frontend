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
  for (const word of ["PAYOUT-EXAMPLE","Incident review","unverified","No owner email approval recorded",
    "Audit timeline","APPROVE","17:08:45 UTC"]) assert.ok(html.includes(word),word);
  assert.doesNotMatch(html,/<button|<form|private|sensitive|<input/);
});

test("owner email confirmation is available only for eligible requests after a separate release",()=>{
  const row = { payoutId:"EXAMPLE", requestedAmountUsd:10, method:"BANK", recordedStatus:"REVIEWING",
    canRequestCode:true, settlementCurrency:"INR", settlementAmount:800,events:[] };
  const display = (fields={},override={}) => renderToStaticMarkup(react.createElement(PayoutHistory,{
    react,adminFetch:()=>assert.fail(),data:{view:"payout-history",readOnly:false,approvalMethod:"EMAIL_OTP",
    pagination:{total:1},rows:[{...row,...fields}],...override} }));
  const approved={recordedStatus:"APPROVED",ownerEmailVerified:true,canConfirm:true};
  assert.match(display(approved),/Send payment confirmation code/);
  assert.doesNotMatch(display(approved,{readOnly:true}),/<button|<input/);
  for(const item of [{incidentReview:true},{recordedStatus:"PAID"},{ownerEmailVerified:false},{canConfirm:false}]) {
    assert.doesNotMatch(display({...approved,...item}),/Send payment confirmation code/);
  }
  assert.match(display(),/Send owner email code/);
  assert.doesNotMatch(display({},{readOnly:true}),/Send owner email code/);
  assert.doesNotMatch(display({},{approvalMethod:null}),/Send owner email code/);
  for(const item of [{incidentReview:true},{recordedStatus:"PAID"},{ownerEmailVerified:true},{canRequestCode:false}]) {
    assert.doesNotMatch(display(item),/Send owner email code/);
  }
});

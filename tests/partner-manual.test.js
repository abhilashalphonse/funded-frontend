import test from "node:test";
import assert from "node:assert/strict";
import react from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PartnerWithdrawals } from "../release/partnerManual.mjs";

test("partner form only offers INR requests against an eligible cleared balance", () => {
  function draw(extra) {
    let index = 0;
    const runtime = { ...react, useState(value) {
      return [index++ ? value : { eligible:true, availableMinor:"1000", minimumMinor:1000, pendingMinor:"500",
        reservedMinor:"0", paidMinor:"0", items:[], ...extra }, () => {}];
    } };
    return renderToStaticMarkup(react.createElement(PartnerWithdrawals,{react:runtime}));
  }
  assert.match(draw(), /Request withdrawal/);
  assert.match(draw(), /Indian bank transfer/);
  assert.match(draw(), /UPI ID/);
  assert.doesNotMatch(draw(), /USDT|OTP|Approve payout/);
  for (const extra of [{eligible:false},{availableMinor:"999"},{reservedMinor:"1000"}]) {
    assert.doesNotMatch(draw(extra), /Request withdrawal|<input/);
  }
  const status = state => draw({reservedMinor:"1200",items:[{payoutId:"EXAMPLE",status:state,
    amountMinor:"1200",inrMinor:"102000",method:"UPI",requestedAt:new Date(),expiresAt:new Date()}]});
  assert.match(status("REQUESTED"),/Cancel request/);
  assert.doesNotMatch(status("APPROVED"),/Cancel request/);
  assert.match(status("APPROVED"),/Awaiting manual transfer/);
});

import assert from "node:assert/strict";

function editor(input) {
  let source = input;
  return {
    edit(before, after = "") {
      assert.equal(source.split(before).length, 2, "Unexpected release boundary " + before.slice(0,55));
      source = source.replace(before, () => after);
    },
    value: () => source,
  };
}

export function updatePartnerAdmin(input) {
  const {edit,value}=editor(input);
  edit(',O=[!a?.commerce&&`Commission processing is paused.`,!a?.settlements&&`New settlements are paused.`].filter(Boolean)');
  edit('O.length>0&&(0,F.jsxs)(`p`,{className:`partner-inline-note`,children:[O.join(` `),` Authorised servicing stays available for existing records.`]}),');
  return value();
}

export function referralAccess(input) {
  const {edit,value}=editor(input);
  // Remove presentation-only notices. Keep permission checks on the actual controls.
  edit('(0,J.jsx)(`div`,{role:`status`,className:`bg-amber-400/10 px-4 py-2 text-center text-xs text-amber-200 lg:ml-[238px]`,children:`Automatic payouts are disabled. Check Payout history for manual approval status.`}),');
  edit('(0,J.jsxs)(`p`,{className:`mb-5 rounded-xl border border-amber-200/20 bg-amber-200/[0.045] p-4 text-sm leading-6 text-amber-100`,children:[(0,J.jsx)(`strong`,{children:`22 December 2026 update.`}),` New payout requests are temporarily on hold. Check your dashboard for availability. The schedules below describe eligibility when requests are open.`]}),');
  edit(',t&&(0,J.jsxs)(`span`,{className:`ij-hold`,children:[(0,J.jsx)(fn,{size:13,"aria-hidden":`true`}),`Payouts on hold`]})');
  edit('s?.financeHold&&(0,J.jsxs)(`span`,{className:`ip-hold`,children:[(0,J.jsx)(fn,{size:13,"aria-hidden":`true`}),`Payouts on hold`]}),');
  edit('(0,J.jsx)(Ae,{title:`Payouts and settlements are on hold`,children:`Withdrawals, payment details and financial statements are temporarily unavailable.`}),');
  edit('Payout history is unavailable. Financial actions remain disabled.', 'Payout history could not be loaded. Refresh to try again.');
  edit('Payouts on hold · Read only', 'Payout history');
  edit('Owner approval requires an email code. Manual payment confirmation requires a second code. Codes and transfers are disabled during the hold. A paid status alone cannot confirm a bank transfer.',
    'Check the bank record before treating a payout as complete.');
  edit('R&&(0,J.jsx)(uv,{}),');
  edit('Reward progress, scaling and withdrawals are temporarily unavailable. You can still view your account overview and trading history.',
    'Manual UPI and bank payout requests are available for eligible Master accounts only.');
  edit('a.executionOpen?`Manual execution`:`Manual execution · New withdrawals paused`','a.executionOpen?`Manual execution`:`View configuration`');
  edit('!c&&!l?`New earnings and withdrawals are paused`:c?`Withdrawals are currently unavailable`:`New commission earnings are paused`','`Commission records`');
  edit('Purchases made during the pause do not accrue commission. ', 'Only eligible purchases earn commission. ');

  // The storefront needs public referral access independently of application intake.
  edit('function PartnerInformation() {','function PartnerInformation({release}) {\n  const enabled=release.commerce===true;');
  edit('enabled: closed, commissionEnabled: false','enabled: closed, commissionEnabled: enabled');
  edit("commissionEnabled: false, commissionRoutes: [], commissionBasis: 'PUBLIC_INFORMATION'",
    "commissionEnabled: enabled, commissionRoutes: release.commissionRoutes, commissionBasis: 'CONFIRMED_PURCHASE_INCLUDING_TAX'");
  edit('t.publicPage===false&&t.portal===true?J.jsx(PartnerInformation,{})',
    't.applications===false&&t.portal===true?J.jsx(PartnerInformation,{release:t})');
  edit('m=p(!s?.financeHold&&(u===`promote`||u===`earn`)?', 'm=p(s?.commerce===true&&(u===`promote`||u===`earn`)?');
  edit('Accept the revised agreement to participate when referrals and earnings open. Student distribution remains available.',
    'Review and accept the current terms to enable referral links. Student distribution remains available.');
  edit('value:o?`ACTIVE`:`PAUSED`','value:o?`ACTIVE`:`INACTIVE`');
  edit('!o&&(0,J.jsx)(Ae,{title:`Referrals are paused`,children:`Purchases during the pause earn no commission. Referral links and campaigns will be available here when their programmes open.`})',
    '!o&&(0,J.jsx)(Ae,{title:`Referral access`,children:`Links appear once the institution owner has accepted the current terms and eligibility is verified.`})');
  edit('o&&!s&&(0,J.jsx)(Ae,{title:`Promotional campaigns are paused`,children:`Standard referral links are available to share.`}),');
  edit('Build long-term commercial value through the approved referral programme when earnings become available.',
    'Earn commission on eligible purchases through your approved referral link.');
  edit('if(!S?.id||!S.email_confirmed_at||D?.publicPage!==!0||D.commerce!==!0)return;',
    'if(!j||!S?.id||!S.email_confirmed_at||D?.publicPage!==!0||D.commerce!==!0)return;');
  assert.doesNotMatch(value(),/payouts?.{0,30}(?:on hold|are disabled)|during the hold|withdrawals paused/i);
  return value();
}

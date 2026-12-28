import test from "node:test";
import assert from "node:assert/strict";
import react from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { referralPath, storefrontTarget, ReferralChoice } from "../release/referralLanding.mjs";

test("join links go through the existing referral parser without altering other routes", () => {
  for (const product of ["", "/1-step", "/2-step", "/instant"]) {
    const original = "/r/test01" + product;
    assert.equal(referralPath("/join/test01" + product), original);
    assert.equal(referralPath(original), original);
  }
  for (const path of ["/", "/partners/portal", "/admin", "/other/join/name", "/joiner/slug"]) {
    assert.equal(referralPath(path), path);
  }
});

test("only product anchors are published while validated selection stays in memory", () => {
  const parse = search => Object.fromEntries(new URLSearchParams(search));
  assert.deepEqual(storefrontTarget("/?partnerRef=test01#challenges",null,null,parse),
    {selection:{partnerRef:"test01"},path:"/"});
  for (const product of ["1-step","2-step","instant"]) {
    const hash = product==="instant" ? "#instant-accounts" : "#challenges";
    const params = product==="instant" ? "" : "&account="+product;
    const target = storefrontTarget("/?partnerRef=test01"+params+hash,product,null,parse);
    assert.equal(target.path,"/"+hash);
    assert.equal(target.selection.partnerRef,"test01");
    if (params) assert.equal(target.selection.account,product);
  }
  assert.deepEqual(storefrontTarget("/#challenges",null,null,parse).selection,{});
  assert.equal(storefrontTarget("/?account=2-step#challenges",null,{},parse).path,"/#challenges");
});

test("saving requires an explicit action and a previous referral cannot be silently replaced", () => {
  const draw = props => renderToStaticMarkup(react.createElement(ReferralChoice, {
    react, slug:"sample",save:assert.fail,decline:assert.fail,...props
  }));
  const fresh = draw({});
  assert.match(fresh,/sample/);
  assert.match(fresh,/up to 30 days/);
  assert.match(fresh,/Save referral/);
  assert.match(fresh,/No thanks/);
  assert.equal((draw({busy:true}).match(/disabled=/g)||[]).length,2);
  assert.match(draw({error:"Unavailable"}),/role="alert">Unavailable/);
  const existing = draw({saved:true});
  assert.doesNotMatch(existing,/sample|Save referral/);
  assert.match(existing,/Keep referral/);
  assert.match(existing,/Clear referral/);
});

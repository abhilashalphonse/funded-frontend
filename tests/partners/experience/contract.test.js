import assert from "node:assert/strict";
import { Buffer } from "node:buffer";
import { once } from "node:events";
import { createServer } from "node:http";
import test from "node:test";
import { applicationPayload, estimateCommission, fragmentToken, isProvisioned, minorUnits, moneyMinor, parseRoster, programmes, safeLink } from "../../../src/partners/experience/model.js";
import { promotionMayFallBack, validPromotion } from "../../../src/partners/experience/promotionQuote.js";
import { partnerRequest } from "../../../src/partners/experience/transport.js";
import { partnerPath, referralDestination, storefrontReferral } from "../../../src/partners/navigation.js";
import { fundedAccountReference } from "../../../src/utils/fundedAccountReference.js";

test("institutional account references use the current Trader code and never display the redemption ID", () => {
  const accountId = "ACG-P-" + "A".repeat(32);
  const account = { accountId, challengeType: "TWO_STEP", institutional: { displayName: "Example Academy" } };
  assert.equal(fundedAccountReference({ ...account, platformAccountCode: "ACG-TC-123456789" }), "ACG-TC-123456789");
  assert.equal(fundedAccountReference({ ...account, platformAccountCode: accountId }), "2-Step Challenge");
  assert.equal(fundedAccountReference({ accountId }), "Challenge Account");
  assert.equal(fundedAccountReference({ accountId: "ACG-" + "C".repeat(16) }), "ACG-" + "C".repeat(16));
});

test("referral redirects select the product and keep voucher credentials out of the landing URL", () => {
  const release = { publicPage: true, promotions: true, commerce: true };
  const campaignId = "6a0a0000-0000-4000-8000-000000000001";
  const voucherCode = campaignId + "." + "s".repeat(43);
  const full = { search: "", hash: "#campaignId=" + campaignId + "&voucherCode=" + voucherCode };
  const route = partnerPath("/r/example-academy/1-step");
  assert.deepEqual(referralDestination(route, release, full), {
    href: "/?account=1-step&partnerRef=example-academy#challenges", offer: { campaignId, voucherCode },
  });
  assert.deepEqual(referralDestination(partnerPath("/r/example-academy"), release, { search: "?campaignId=" + campaignId, hash: "" }), {
    href: "/?account=2-step&partnerRef=example-academy#challenges", offer: { campaignId },
  });
  assert.deepEqual(referralDestination(partnerPath("/r/example-academy/instant"), release, full), {
    href: "/?partnerRef=example-academy#instant-accounts", offer: null,
  });
  assert.deepEqual(referralDestination(route, { ...release, commerce: false }, full), {
    href: "/?account=1-step#challenges", offer: null,
  });
  assert.equal(partnerPath("/r/example-academy/not-a-product"), null);
  assert.deepEqual(storefrontReferral("?partnerRef=https://other.invalid&account=1-step"), { slug: null, challenge: "1step" });
});

test("application uses the exact category-specific payload", () => {
  for (const programme of programmes) {
    const form = new FormData();
    for (const [k, v] of Object.entries({ name: "One", email: "one@example.test", organisationName: "Example", countryCode: "pt", description: "An application", [programme.field]: programme.id === "INSTITUTIONAL" ? "12" : "Details" })) form.set(k, v);
    const payload = JSON.parse(JSON.stringify(applicationPayload(programme, form)));
    assert.equal(payload.category, programme.id);
    assert.deepEqual(Object.keys(payload.business).sort(), ["countryCode", "description", "organisationName", programme.field].sort());
    assert.equal(payload.business[programme.field], programme.id === "INSTITUTIONAL" ? 12 : "Details");
  }
});

test("commission estimation honors exact 30 percent and money formatting preserves atomic units", () => {
  assert.equal(estimateCommission("1000.15", 3000), 30005n);
  assert.equal(estimateCommission("1.99", 3000), 60n);
  for (const invalid of ["1E5", "-20", "2.999", ""]) assert.equal(estimateCommission(invalid, 3000), null);
  assert.equal(estimateCommission("100", 4000), null);
  assert.equal(minorUnits("20.10"), "2010");
  assert.equal(minorUnits("20.123"), null);
  assert.equal(moneyMinor("900719925474099300001", "USDT", 6).replace(/[^\d.]/g, ""), "900719925474099.300001");
  assert.equal(moneyMinor("23", "USDT"), "Unavailable");
});

test("roster normalization, link safety and request state use production contracts", () => {
  assert.deepEqual(parseRoster('\uFEFFEmail\r\n"One@EXAMPLE.test"\r\ntwo@example.test'), [{ email: "one@example.test" }, { email: "two@example.test" }]);
  assert.throws(() => parseRoster("one@example.test\nONE@example.test"), /once/);
  assert.throws(() => parseRoster("Name,Email\nOne,one@example.test"), /valid email/);
  assert.equal(fragmentToken("#token=" + "a".repeat(43)), "a".repeat(43));
  assert.equal(fragmentToken("#token=" + "a".repeat(43) + "&token=replaced"), null);
  assert.equal(safeLink("javascript:alert(1)"), null);
  assert.equal(safeLink("//other.example"), null);
  assert.equal(isProvisioned({ state: "PROVISIONING", accountId: "partial" }), false);
  assert.equal(isProvisioned({ state: "ACTIVE" }), false);
  assert.equal(isProvisioned({ state: "ACTIVE", accountId: "account" }), true);
});

test("scoped HTTP transport sends the existing session and idempotency key and preserves API errors", async t => {
  const requests = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    requests.push({ path: req.url, headers: req.headers, body: Buffer.concat(chunks).toString() });
    if (req.url.includes("financial-statement")) {
      res.writeHead(200, { "Content-Type": "text/csv" }).end("record_id\nexample\n");
    } else {
      res.writeHead(403, { "Content-Type": "application/json", "Retry-After": "30" })
        .end(JSON.stringify({ success: false, code: "MFA_REQUIRED", message: "Verify MFA", retryable: false }));
    }
  }).listen(0, "127.0.0.1");
  t.after(() => server.close());
  await once(server, "listening");
  const original = globalThis.fetch;
  globalThis.fetch = (path, init) => original("http://127.0.0.1:" + server.address().port + path, init);
  t.after(() => { globalThis.fetch = original; });
  const session = async () => "existing-session";
  await assert.rejects(() => partnerRequest("/i/settlements", { scope: "admin", getAccessToken: session, body: { exact: true }, method: "POST", idempotencyKey: "test-key" }),
    { status: 403, code: "MFA_REQUIRED", retryAfter: "30", retryable: false });
  assert.equal(requests[0].path, "/api/admin/partners/i/settlements");
  assert.equal(requests[0].headers.authorization, "Bearer existing-session");
  assert.equal(requests[0].headers["idempotency-key"], "test-key");
  assert.equal(requests[0].body, '{"exact":true}');
  const csv = await partnerRequest("/portal/institutions/i/financial-statement", { getAccessToken: session, format: "csv" });
  assert.equal(await csv.text(), "record_id\nexample\n");
  await assert.rejects(() => partnerRequest("/private", { scope: "admin" }), { code: "AUTH_REQUIRED" });
  assert.equal(requests.length, 2);
});


test("verified promotions bind the eligible product and allow explicit fallback for known offer failures", () => {
  const product = { productType: "CHALLENGE", challengeDefinition: { step: "2step", accountSize: 5000 } };
  const quote = { quoteId: "quote", campaignId: "campaign", expiresAt: "2099-12-01T10:00:00Z",
    product: { productType: "CHALLENGE", productCode: "2step", accountSize: 5000 }, partner: { displayName: "Example" },
    price: { currency: "USD", standardMinor: 5000, discountMinor: 1000, amountMinor: 4000 } };
  assert.equal(validPromotion(quote, "campaign", product), true);
  assert.equal(validPromotion({ ...quote, price: { ...quote.price, amountMinor: 3999 } }, "campaign", product), false);
  assert.equal(validPromotion({ ...quote, expiresAt: "2000-12-01T10:00:00Z" }, "campaign", product), false);
  assert.equal(validPromotion(quote, "different-campaign", product), false);
  assert.equal(promotionMayFallBack({ code: "PARTNER_VOUCHER_EXPIRED" }), true);
  assert.equal(promotionMayFallBack({ code: "PARTNERS_UNAVAILABLE" }), false);
});

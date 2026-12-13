import assert from "node:assert/strict";
import test from "node:test";
import { fetchCaption, fetchPrivateProof, fetchVerification, formatPayout, proofForPayout, saveSharing } from "../../../src/partners/proof/api.js";

test("the existing payout modal looks up paid Master and Instant receipts by their persisted source IDs", () => {
  assert.deepEqual(proofForPayout({ status: "PAID", payoutId: "master-1" }), { source: "MASTER", settlementId: "master-1" });
  assert.deepEqual(proofForPayout({ status: "paid", certificateId: "instant-1" }), { source: "INSTANT", settlementId: "instant-1" });
  assert.equal(proofForPayout({ status: "APPROVED", payoutId: "master-1" }), null);
  assert.equal(proofForPayout({ status: "SENT", payoutId: "master-1" }), null);
});

test("proof separates unauthenticated verification from owner and tenant-scoped requests", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (path, request) => {
    calls.push({ path, request });
    if (path.endsWith("caption")) return new Response("Approved caption", { headers: { "Content-Type": "text/plain; charset=utf-8" } });
    return new Response(JSON.stringify({ success: true, data: { status: "VALID" } }), {
      headers: { "Content-Type": "application/json" },
    });
  });
  const auth = { getAccessToken: async () => "fixture-token" };
  const expectedVersion = 2;
  await fetchVerification("verification-id");
  await fetchPrivateProof("MASTER", "receipt", auth);
  await saveSharing("certificate", { action: "REVOKE", expectedVersion }, auth);
  assert.equal(await fetchCaption("institution", "certificate", auth), "Approved caption");
  assert.equal(calls[0].path, "/api/partners/certificates/verification-id");
  assert.equal(calls[0].request.headers.Authorization, undefined);
  assert.equal(calls[0].request.credentials, "omit");
  assert.equal(calls[1].path, "/api/customer/partner-certificates/by-settlement/MASTER/receipt");
  assert.equal(calls[1].request.headers.Authorization, "Bearer fixture-token");
  assert.equal(calls[2].path, "/api/customer/partner-certificates/certificate/consent");
  assert.equal(calls[2].request.method, "POST");
  assert.deepEqual(JSON.parse(calls[2].request.body), { action: "REVOKE", expectedVersion });
  assert.equal(calls[3].path, "/api/partners/portal/institutions/institution/proof/certificates/certificate/assets/caption");
});

test("payout display preserves fractional USDT and the authoritative currency", () => {
  assert.equal(formatPayout({ amountMinor: "109278495", currency: "USDT", scale: 6 }), "109.278495 USDT");
  assert.equal(formatPayout({ amountMinor: "900719925474125000", currency: "INR", scale: 2 }), "9,007,199,254,741,250.00 INR");
});

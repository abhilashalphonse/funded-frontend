import assert from "node:assert/strict";
import test from "node:test";
import { fetchPartnerIdentity, fetchPartnerProgrammes, submitPartnerApplication } from "../src/partners/api.js";

test("the public Partners client uses the foundation API without customer authorization", async t => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (path, options) => {
    calls.push({ path, ...options });
    return Response.json({ success: true, data: { received: true } });
  });
  const application = { category: "INSTITUTIONAL" };
  await fetchPartnerProgrammes();
  await submitPartnerApplication(application);
  assert.equal(calls[0].path, "/api/partners/programmes");
  assert.equal(calls[0].headers.Authorization, undefined);
  assert.equal(calls[1].path, "/api/partners/applications");
  assert.equal(calls[1].method, "POST");
  assert.deepEqual(JSON.parse(calls[1].body), application);
});

test("partner identity requires the existing access token and preserves the server's MFA response", async t => {
  const fetch = t.mock.method(globalThis, "fetch", async (path, options) => {
    assert.equal(path, "/api/partners/portal/me");
    assert.equal(options.headers.Authorization, "Bearer fixture-access-token");
    return Response.json({ success: false, code: "MFA_REQUIRED", message: "Complete MFA." }, { status: 403 });
  });
  await assert.rejects(() => fetchPartnerIdentity(null), { status: 401, code: "AUTH_REQUIRED" });
  assert.equal(fetch.mock.callCount(), 0);
  await assert.rejects(() => fetchPartnerIdentity("fixture-access-token"), { status: 403, code: "MFA_REQUIRED" });
  assert.equal(fetch.mock.callCount(), 1);
});

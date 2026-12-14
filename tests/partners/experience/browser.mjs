import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "vite";

const playwrightPath = process.env.PLAYWRIGHT_MODULE;
if (!playwrightPath) throw new Error("Set PLAYWRIGHT_MODULE to the installed Playwright index.mjs.");
const { chromium, webkit } = await import(pathToFileURL(resolve(playwrightPath)));
const host = "127.0.0.1";
const port = 4179;
const base = "http://" + host + ":" + port;
process.env.VITE_SUPABASE_URL = base;
process.env.VITE_SUPABASE_ANON_KEY = "local-contract-fixture-key";
process.env.VITE_API_URL = base;
process.env.VITE_INSTANT_STAGING_CHECKOUT = "true";
process.env.VITE_INSTANT_ACCOUNTS_PREVIEW = "true";
const outputs = process.env.PARTNERS_EVIDENCE_DIR;
const publicOnly = process.env.PARTNERS_BROWSER_SCOPE === "public";
const designOnly = process.env.PARTNERS_BROWSER_SCOPE === "design";
if (outputs) await mkdir(outputs, { recursive: true });

const server = await createServer({
  server: { host, port, strictPort: true },
  plugins: [{
    name: "partners-contract-fixture",
    configureServer(vite) {
      vite.middlewares.use((req, _res, next) => {
        if (/^\/(?:partners\/[^?]+|fixture-payment|fixture-instant|admin)(?:\?|$)/.test(req.url)) {
          req.url = "/tests/partners/experience/fixture.html" + (req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "");
        }
        next();
      });
    },
  }],
});
await server.listen();

const ownerId = "6a0a0000-0000-4000-8000-000000000001";
const partnerId = "6a0a0000-0000-4000-8000-000000000002";
const allocationId = "6a0a0000-0000-4000-8000-000000000003";
const digest = "d".repeat(64);
const studentToken = "s".repeat(43);
const partnerToken = "p".repeat(43);
const future = "2099-12-01T10:00:00.000Z";
const portalExpiry = "2027-03-31T10:00:00.000Z";
const brand = { displayName: "Example Trading Academy", partnerId };
const sampleLogo = "iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAAZUlEQVR4nO3TwQmAMAwF0A7Ti7j/uVN4dxQHEKQRSoI++Mf88A5J69teKi1dAAQEBJQtAAL6Oeg8xnMmx+4VoNWg6Cm8LgJ9FhS9UKB0UHQvEFB5ULkvAyoTICAgoOwAAQH1xaALZ3Xk7Fxq8ucAAAAASUVORK5CYII=";
const verifiedFactor = { id: "fixture-factor", factor_type: "totp", status: "verified" };
const user = { id: ownerId, email: "tester@example.test", email_confirmed_at: "2026-01-01T10:00:00.000Z",
  aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, factors: [verifiedFactor] };

function session(aal) {
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const encoded = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return { access_token: encoded({ alg: "HS256" }) + "." + encoded({ sub: ownerId, aal, exp: expiry }) + ".fixture",
    refresh_token: "fixture-refresh", expires_at: expiry, expires_in: 3600, token_type: "bearer", user };
}

async function setup(browser, { mobile = false, aal, locked = false, enroll = false, readOnly = false, programsOff = false, expired = false, allProgrammes = false, viewport, portalMode = "", persistent } = {}) {
  const options = { viewport: viewport ?? (mobile ? { width: 390, height: 844 } : { width: 1440, height: 1024 }), isMobile: mobile, hasTouch: mobile, acceptDownloads: true };
  const context = persistent ? await browser.launchPersistentContext(persistent, { ...options, headless: true }) : await browser.newContext(options);
  const errors = [];
  const tracked = [];
  const empty = portalMode === "design-empty";
  const populated = portalMode === "design-populated";
  let statusReads = 0;
  const createdAt = "2026-11-18T10:00:00Z";
  const registry = [
    { ...brand, legalName: brand.displayName, slug: "example-trading-academy", status: "PENDING" },
    { partnerId: "fixture-02", displayName: "Meridian Trading Institute", slug: "meridian-trading-institute", status: "ACTIVE" },
    { partnerId: "fixture-03", displayName: "Northline Market Education", slug: "northline-market-education", status: "ACTIVE" },
    { partnerId: "fixture-04", displayName: "Alder Market Academy", slug: "alder-market-academy", status: "PENDING" },
    { partnerId: "fixture-05", displayName: "Greyhaven Trading Network", slug: "greyhaven-trading-network", status: "SUSPENDED" },
    { partnerId: "fixture-06", displayName: "Westbridge Trading School", slug: "westbridge-trading-school", status: "ACTIVE" },
    { partnerId: "fixture-07", displayName: "Tandem Market Lab", slug: "tandem-market-lab", status: "PENDING" },
    { partnerId: "fixture-08", displayName: "Atlas Market Education", slug: "atlas-market-education", status: "ACTIVE" },
    { partnerId: "fixture-09", displayName: "Montane Trading Academy", slug: "montane-trading-academy", status: "ACTIVE" },
    { partnerId: "fixture-10", displayName: "Harbour Markets Academy", slug: "harbour-markets-academy", status: "ACTIVE" },
    ...Array.from({ length: 92 }, (_, index) => ({
      partnerId: "fixture-seed-" + index, displayName: "QA Institution " + (index + 11), slug: "qa-institution-" + (index + 11), status: "ACTIVE",
    })),
    { partnerId: "fixture-remote", displayName: "Juniper Education Group", slug: "juniper-education-group", status: "ACTIVE" },
  ].map((item, index) => ({
    createdAt, category: "INSTITUTIONAL", legalName: item.displayName,
    primaryContact: { name: ["Alex Mercer", "Jamie Chen", "Morgan Blake", "Taylor Singh"][index % 4], email: "fixture-" + index + "@example.test" }, ...item,
  }));
  const adminInbox = [
    { applicationId: "fixture-app", category: "INSTITUTIONAL", status: "SUBMITTED", createdAt, business: { organisationName: "Example Trading Academy", countryCode: "PT", studentCount: 20, description: "We run structured market education and want to give students a dedicated place to track their progression." }, contact: { name: "Test Applicant", email: "applicant@example.test" } },
    { applicationId: "fixture-app-02", category: "AFFILIATE", status: "IN_REVIEW", createdAt, business: { organisationName: "Open Market Journal", countryCode: "GB", promotionChannels: "Newsletter" }, contact: { name: "Sam Jordan", email: "journal@example.test" } },
    { applicationId: "fixture-app-03", category: "IB", status: "SUBMITTED", createdAt, business: { organisationName: "Crestline Trading Network", countryCode: "IN", brokerageDetails: "Community education and introducing services" }, contact: { name: "Dana Shah", email: "network@example.test" } },
    { applicationId: "fixture-app-04", category: "INSTITUTIONAL", status: "APPROVED", createdAt, business: { organisationName: "Summit Education Lab", countryCode: "GB" }, contact: { name: "Avery Claire", email: "summit@example.test" } },
  ];
  if (portalMode) await context.addInitScript(mode => sessionStorage.setItem("portal-fixture-mode", mode), portalMode);
  if (aal) await context.addInitScript(active => {
    if (!localStorage.getItem("sb-127-auth-token")) localStorage.setItem("sb-127-auth-token", JSON.stringify(active));
  }, session(aal));
  await context.route("**/*", async route => {
    const req = route.request();
    const url = new URL(req.url());
    if (url.origin !== base) return route.abort();
    const path = url.pathname;
    if (!/^\/(?:api|auth\/v1)(?:\/|$)/.test(path)) return route.continue();
    const post = req.method() !== "GET";
    const body = req.postDataJSON();
    const headers = req.headers();
    tracked.push({ path, method: req.method(), body, headers, search: url.search });
    const data = (result, status = 200) => route.fulfill({ status, json: { success: true, data: result } });
    const error = (code, message, status = 404) => route.fulfill({ status, json: { success: false, code, message, retryable: false } });
    const paged = (items, fallbackSize = 25) => {
      const current = Number(url.searchParams.get("page") || 1);
      const size = Number(url.searchParams.get("pageSize") || fallbackSize);
      return { items: items.slice((current - 1) * size, current * size), pagination: {
        page: current, pageSize: size, totalPages: Math.ceil(items.length / size), total: items.length,
      } };
    };
    const urlSession = req.headers().authorization?.split(".")[1];
    const verified = urlSession && JSON.parse(Buffer.from(urlSession, "base64url")).aal === "aal2";
    if (path === "/auth/v1/user") return route.fulfill({ json: enroll && !verified ? { ...user, factors: [] } : user });
    if (path === "/auth/v1/token") return route.fulfill({ json: session("aal2") });
    if (path === "/auth/v1/factors") return route.fulfill({ json: { id: "fixture-factor", type: "totp", totp: {
      secret: "FIXTURESECRET", qr_code: '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><path fill="#aaa" d="M0 0h20v20H0z"/></svg>',
    } } });
    if (path === "/auth/v1/factors/fixture-factor/challenge") return route.fulfill({ json: { id: "fixture-challenge", type: "totp", expires_at: 4100000000 } });
    if (path === "/auth/v1/factors/fixture-factor/verify") return route.fulfill({ json: session("aal2") });
    if (path === "/api/partners/release") return data({
      publicPage: true, applications: true, admin: true, portal: true, activation: true, students: true,
      promotions: false, commerce: portalMode === "referral-on", settlements: false, certificates: true,
    });
    if (path === "/api/partners/referrals/redesign-fixture") return data({ partner: brand, campaigns: [],
      ...(post && { attributionRef: "consented-fixture-referral", expiresAt: future }),
    });
    if (path === "/api/partners/referral-registration") return data({ status: "ATTRIBUTED" });
    if (path.endsWith("/acquisition-funnel")) return data({
      commerce: { currency: "USD", revenueMinor: empty ? "0" : "35000", earnedMinor: empty ? "0" : "10500", exclusiveRevenueMinor: "0" },
      sources: [{ source: "REFERRAL", visitors: 20, customers: 5, trials: 2, institutional: 0, traded: 3,
        checkout: 4, firstPaid: 2, repeat: 1, registrationBps: 2500, firstPaidBps: 4000, repeatBps: 5000 },
      { source: "STUDENT", visitors: null, customers: 4, trials: 0, institutional: 4, traded: 1,
        checkout: 1, firstPaid: 1, repeat: 0, registrationBps: null, firstPaidBps: 2500, repeatBps: 0 }].map(source =>
          empty ? Object.fromEntries(Object.entries(source).map(([field, value]) => [field, typeof value === "number" ? 0 : value])) : source),
    });
    if (path === "/api/partners/programmes") return programsOff
      ? error("PARTNERS_UNAVAILABLE", "This partner feature is unavailable.")
      : data({ programmes: ["INSTITUTIONAL", "AFFILIATE", "IB"].map(category => ({ category, applicationsEnabled: allProgrammes || category !== "IB" })), referralCommissionBps: 3000 });
    if (path === "/api/partners/applications" && post) return data({ received: true }, 202);
    if (path === "/api/partners/invitations/credential" && headers["x-partners-credential"] === partnerToken) return data({ ...brand, expiresAt: future,
      agreement: { version: 1, documentReference: "/test-terms.pdf", documentSha256: digest } });
    if (path === "/api/partners/invitations/credential/accept" && headers["x-partners-credential"] === partnerToken) {
      assert.equal(body.documentSha256, digest);
      if (!verified) return error("MFA_REQUIRED", "Complete two-factor authentication.", 403);
      return data({ partnerId, status: "ACTIVE", role: "OWNER" });
    }
    if (path === "/api/partners/portal/me") {
      if (!verified && locked) return error("MFA_REQUIRED", "Complete two-factor authentication.", 403);
      return data({ memberships: [{ ...brand, ...(designOnly && { brandingId: "fixture-brand" }), slug: "example-trading-academy", role: readOnly ? "FINANCE_VIEWER" : "OWNER",
        permissions: readOnly ? ["FINANCE_READ"] : ["CLAIM_READ", "CLAIM_MANAGE", "CAMPAIGN_READ", "FINANCE_READ", "ANALYTICS_READ", "WITHDRAWAL_REQUEST", "PROOF_READ"] }] });
    }
    if (path === "/api/partners/branding/fixture-brand/logo") return route.fulfill({ contentType: "image/png", body: Buffer.from(sampleLogo, "base64") });

    if (path === "/api/admin/partners/" + partnerId + "/student-allocations" && post)
      return data({ allocationId, status: "ACTIVE" }, 201);
    if (path.endsWith("/overview")) return data(readOnly ? {
      referredRevenue: { amountMinor: "0", currency: "USD", scale: 2 },
      earnedCommission: { amountMinor: "0", currency: "USD", scale: 2 },
    } : {
      availableStudentBenefits: 9, activePromotions: portalMode === "paused" ? 0 : 1,
      referredRevenue: { amountMinor: "35000", currency: "USD", scale: 2 },
      earnedCommission: { amountMinor: "1234", currency: "USD", scale: 2 },
    });
    if (path.endsWith("/settlement-destinations")) return data({
      canConfigure: !empty, enabled: portalMode === "finance-open" || populated, currentRailReference: "fixture-rail",
      verifiedDestinations: [{ railReference: "fixture-rail", label: "Verified INR destination", currency: "INR" }],
      destinations: [{ railReference: "fixture-rail", label: "Verified INR destination", currency: "INR" }],
    });
    if (path.endsWith("/proof/analytics")) return data({
      accountsActivated: empty ? 0 : 8, phase1Completed: empty ? 0 : 3, phase2Completed: empty ? 0 : 1, fundedStageAccounts: empty ? 0 : 1,
      studentsReceivingFirstPayout: 0, approvedCertificatesAvailable: 0,
    });
    if (path.endsWith("/proof/certificates") && path.startsWith("/api/partners/")) return data(paged(populated ? [{
      certificateId: "fixture-certificate", institutionName: brand.displayName, settledAt: "2026-12-10T12:00:00Z",
      verificationUrl: "/verify/fixture-certificate-safe", assets: ["certificate", "social-post", "social-story"],
      amountMinor: "18000", scale: 2, currency: "USD",
      caption: "Approved fixture asset for this workspace. The student consented to institutional sharing.",
    }] : []));
    if (path === "/api/admin/partners/student-offers") return data(paged([{
      studentOfferId: "fixture-offer", duplicateScope: "PROGRAMME",
      offerSnapshot: { rules: { phase1ProfitTarget: 8, phase2ProfitTarget: 5 } },
    }]));
    if (path.endsWith("/student-allocations")) return post ? data({ allocationId }, 201) : data(paged(empty ? [] : [{
      allocationId, status: "ACTIVE", expiresAt: portalExpiry, quantity: 20, distribution: ["EMAIL", "LINK"], available: 9, reserved: 3, consumed: 8, activated: 7,
      accountConfiguration: { step: "2step", accountSize: 5000 },
    }]));
    if (path.endsWith("/student-invitations/export")) return route.fulfill({ contentType: "text/csv", body: "invitationId,claimUrl\r\nexample,http://localhost/claim\r\n" });
    if (path.endsWith("/student-invitations")) return post
      ? data({ batchId: "fixture-batch", issued: 1, rejected: 0, results: [{ invitationId: "fixture-invitation", mode: body.mode, status: "ISSUED" }] }, 201)
      : data(paged((empty ? [] : [
        { invitationId: "one", mode: "EMAIL", email: "student-one@example.test", status: "ISSUED", expiresAt: portalExpiry, delivery: "SENT" },
        { invitationId: "two", mode: "EMAIL", email: "student-two@example.test", status: "REDEEMED", expiresAt: portalExpiry, activatedAt: "2026-12-10T10:00:00Z", progression: { phase: 1, status: "ACTIVE" } },
        { invitationId: "three", email: "student-three@example.test", status: "REVOKED", expiresAt: portalExpiry },
        ...(populated ? [
          { invitationId: "four", mode: "EMAIL", email: "student-four@example.test", status: "ISSUED", expiresAt: portalExpiry, delivery: "PENDING" },
          { invitationId: "five", mode: "LINK", status: "REDEEMED", expiresAt: portalExpiry, activatedAt: "2026-12-13T10:00:00Z", progression: { phase: 2, status: "ACTIVE" } },
        ] : []),
      ]).filter(row => (!url.searchParams.get("search") || row.email?.includes(url.searchParams.get("search"))) &&
        (!url.searchParams.get("status") || row.status === url.searchParams.get("status")) &&
        (!url.searchParams.get("delivery") || row.delivery === url.searchParams.get("delivery"))), populated ? 4 : 25));
    if (path.endsWith("/campaigns")) return data(paged([{ campaignId: "fixture-campaign", state: "ACTIVE", discountBps: 2000, quantity: 20, remaining: 12,
      startsAt: "2026-12-01T10:00:00.000Z", endsAt: portalExpiry, eligibleProducts: [{ productType: "CHALLENGE", productCode: "2step", accountSize: 5000 }],
      distributionPath: "/r/example-trading-academy?campaignId=fixture-campaign" }]));
    if (path.endsWith("/commerce-metrics")) return data({ currency: "USD", grossRevenueMinor: "35000", confirmedOrders: 4, acquiredCustomers: 3 });
    if (path.endsWith("/commissions")) return data({ ...paged(empty ? [] : [
      { entryId: "fixture-ledger", createdAt: "2026-12-10T10:00:00.000Z", amountMinor: "1234", currency: "USD", clearanceState: "PENDING" },
      ...(populated ? [{ entryId: "sample-cleared", createdAt: "2026-12-01T10:00:00.000Z", amountMinor: "2800", currency: "USD", clearanceState: "CLEARED" }] : []),
    ]), balances: { currency: "USD", scale: 2, pendingMinor: empty ? "0" : "1234", clearedMinor: populated ? "2800" : "0",
      paidMinor: populated ? "1500" : "0", availableMinor: populated ? "1300" : "0" } });
    if (path.endsWith("/settlements")) return post ? data({ settlementId: "fixture-withdrawal" }, 201) : data(paged(populated ? [
      { settlementId: "sample-paid", amountMinor: "1500", currency: "USD", state: "PAID", createdAt: "2026-12-12T10:00:00.000Z" },
    ] : []));
    if (path.endsWith("/financial-statement")) return route.fulfill({ contentType: "text/csv", body: "record_id\nfixture-ledger\n" });
    if (path === "/api/partners/claims/credential" && headers["x-partners-credential"] === studentToken) return data({
      ...brand, expiresAt: future, offerRevision: digest,
      offer: { step: "2step", accountSize: 5000, leverage: 100, rules: { phase1ProfitTarget: 8, phase2ProfitTarget: 5, dailyLoss: 5, maxLoss: 10, minTradingDays: 4 },
        commercial: { profitSplit: 80, payoutFrequency: "Biweekly", newsTrading: true, weekendHolding: false } },
    });
    if (path === "/api/partners/claims/credential/session" && headers["x-partners-credential"] === studentToken) {
      if (portalMode === "student-already-claimed") return error("STUDENT_ALREADY_CLAIMED", "This verified student has already claimed a complimentary Challenge in the Institutional Partnership Programme.", 409);
      return tracked.some(call => call.path.endsWith("/redeem"))
        ? data({ redemption: { redemptionId: "fixture-redemption", state: "PROVISIONING" } }) : data({ eligible: true });
    }
    if (path === "/api/partners/invitations/credential/session") return data({ eligible: true });
    if (path === "/api/partners/claims/credential/redeem" && headers["x-partners-credential"] === studentToken) {
      assert.equal(body.offerRevision, digest);
      assert.match(headers["idempotency-key"], /^[a-f0-9-]{36}$/);
      return data({ redemptionId: "fixture-redemption", state: "PROVISIONING" }, 202);
    }
    if (path === "/api/partners/claims/redemptions/fixture-redemption") {
      return data(++statusReads > 1 ? { state: "ACTIVE", accountId: "genuine-fixture-account", redemptionId: "fixture-redemption" }
        : { state: "PROVISIONING", redemptionId: "fixture-redemption" });
    }
    if (path === "/api/admin/me") return data({ role: "SUPER_ADMIN" });
    if (path === "/api/admin/partners/institutions/invite" && post) {
      const partner = { displayName: body.institutionName, legalName: body.institutionName, slug: "elan-trading-academy",
        primaryContact: { name: body.contactName, email: body.email }, category: "INSTITUTIONAL",
        partnerId: "fixture-new-partner", status: "PENDING", createdAt };
      registry.unshift(partner);
      return data({ ...partner, invitation: { invitationId: "fixture-owner-invite", delivery: "PENDING" } }, 201);
    }
    if (path === "/api/admin/partners/" || path === "/api/admin/partners") {
      if (post) {
        const partner = { ...body, partnerId: "fixture-new-partner", status: "PENDING", createdAt };
        registry.unshift(partner);
        return data(partner, 201);
      }
      return data(paged(registry));
    }
    if (path === "/api/admin/partners/applications") return data(paged(adminInbox.filter(item =>
      (!url.searchParams.get("status") || item.status === url.searchParams.get("status")) &&
      (!url.searchParams.get("category") || item.category === url.searchParams.get("category")))));
    if (path === "/api/admin/partners/applications/fixture-app/review") {
      const item = adminInbox[0];
      item.status = body.status;
      item.review = { note: body.note };
      return data(item);
    }
    if (/^\/api\/admin\/partners\/[^/]+$/.test(path)) {
      const partner = registry.find(item => path.endsWith("/" + item.partnerId));
      if (partner) return data(partner);
    }
    if (/\/api\/admin\/partners\/.+\/(invitations|branding|memberships|agreements|settlements|finance\/destinations|finance\/treasury-quotes|commerce-reconciliation|proof\/certificates)$/.test(path)) return data(paged([]));
    const promotion = { quoteId: "signed-fixture-quote", campaignId: "fixture-campaign", expiresAt: future, partner: brand,
      product: { accountSize: 5000, productCode: "2step", productType: "CHALLENGE", revision: "fixture-v1" },
      price: { standardMinor: 5000, discountMinor: 1000, amountMinor: 4000, currency: "USD" } };
    if (path === "/api/payments/partner-quotes") return expired ? error("PARTNER_CAMPAIGN_EXHAUSTED", "This offer is exhausted.", 409) : data(promotion, 201);
    if (path === "/api/payments/quote") return data({ amount: body.quoteId ? 40 : 50, currency: "USD", pricingVersion: "fixture-v1", ...(body.quoteId && { commerceQuote: promotion }) });
    if (path === "/api/payments/upi/quote") return data({ available: true, providerAmount: body.quoteId ? 3300 : 4000, quoteToken: "fixture-upi", expiresAt: Date.now() + 300000, ...(body.quoteId && { commerceQuote: promotion }) });
    if (path === "/api/instant/checkout/quote") return data({ allocationUsd: 1000, accountCount: 1,
      pricingVersion: "fixture-instant", termsDigest: digest, termsDocument: "Fixture Instant V5 terms.",
      priceUsdCents: 2925, paymentMethod: "USDT_TRX" });
    if (path === "/api/instant/checkout/orders") return post
      ? data({ paymentId: "fixture-instant-order", amount: 29.25, currency: "USD", allocationUsd: 1000,
        accountCount: 1, status: "WAITING", paymentMethod: "USDT_TRX" }, 201)
      : data(null);
    return data({});
  });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error));
  page.setDefaultTimeout(12000);
  return { context, page, tracked, errors };
}

async function screenshot(page, name, fullPage = true) {
  if (outputs) await page.screenshot({ path: join(outputs, name), fullPage, animations: "disabled" });
}

async function useCase(browser, settings, run) {
  const env = await setup(browser, settings);
  try {
    await run(env);
    assert.deepEqual(env.errors, []);

  } finally { await env.context.close(); }
}

try {
  for (const [engine, browserType] of [["chromium", chromium], ["webkit", webkit]]) {
    const browser = await browserType.launch({ headless: true });
    const mobile = engine === "webkit";
    try {
      if (designOnly) {
        const device = mobile ? "mobile" : "desktop";
        for (const state of ["populated", "empty"]) {
          await useCase(browser, { mobile, aal: "aal2", portalMode: "design-" + state }, async ({ page, tracked }) => {
            const home = base + "/partners/portal/" + partnerId;
            await page.goto(home + "?tab=claim");
            await page.getByText(state === "empty" ? "No student invitations yet." : "student-two@example.test", { exact: true }).waitFor();
            await screenshot(page, "claim-" + state + "-" + device + ".png");
            if (state === "populated") {
              await page.getByRole("navigation", { name: "Pagination" }).getByRole("button", { name: "Next" }).click();
              await page.getByText("Single-use link", { exact: true }).waitFor();
              await page.getByRole("navigation", { name: "Pagination" }).getByRole("button", { name: "Previous" }).click();
              await page.getByRole("searchbox", { name: "Search students" }).fill("student-two");
              await page.getByRole("button", { name: "Search", exact: true }).click();
              await page.getByText("student-two@example.test", { exact: true }).waitFor();
              assert.equal(await page.getByText("student-one@example.test", { exact: true }).count(), 0);
              await page.getByLabel("Invitation status").selectOption("ISSUED");
              await page.getByText("No students match these filters.").waitFor();
              await page.getByRole("button", { name: "Clear filters" }).click();
              await page.getByLabel("Email delivery").selectOption("PENDING");
              await page.getByText("student-four@example.test", { exact: true }).waitFor();
              assert.ok(tracked.some(call => call.search.includes("delivery=PENDING")));
              await page.getByRole("button", { name: "Invite students", exact: true }).click();
              const invitation = page.getByRole("dialog", { name: "Invite students" });
              await invitation.waitFor();
              await screenshot(page, "claim-invite-" + device + ".png", false);
              await page.keyboard.press("Escape");
              await invitation.waitFor({ state: "hidden" });
            }
            await page.getByRole("link", { name: "Promote", exact: true }).click();
            await page.getByText(state === "empty" ? "No approved assets on this page." : "Approved fixture asset for this workspace.", { exact: false }).waitFor();
            await screenshot(page, "promote-" + state + "-" + device + ".png");
            if (state === "populated") {
              await page.getByLabel("Instant Account referral link", { exact: true }).waitFor();
              const copy = page.getByRole("button", { name: "Copy Instant Account referral link" });
              if (await copy.count() && !mobile) {
                await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
                await copy.click();
                await page.getByText("Copied.", { exact: true }).waitFor();
              }
            }
            await page.getByRole("link", { name: "Earn", exact: true }).click();
            await page.getByText(state === "empty" ? "No commission transactions yet." : "sample-paid", { exact: true }).waitFor();
            await page.getByRole("region", { name: "Acquisition funnel" }).getByLabel("From").waitFor();
            await screenshot(page, "earn-" + state + "-" + device + ".png");
            const download = page.waitForEvent("download");
            await page.getByRole("button", { name: "Download financial statement" }).click();
            assert.equal((await download).suggestedFilename(), "partner-financial-statement.csv");
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
          });
        }
        console.log(device + " — portal states rendered and interactions verified");
        continue;
      }
      console.log(engine + " — public privacy, policy and responsive layout");
      for (const [device, viewport] of [
        ["desktop", { width: 1440, height: 1024 }],
        ["tablet", { width: 834, height: 1112 }],
        ["mobile", { width: 390, height: 844 }],
        ["compact", { width: 320, height: 700 }],
      ]) {
        await useCase(browser, { mobile: ["mobile", "compact"].includes(device), viewport, allProgrammes: true }, async ({ page, tracked }) => {
          await page.goto(base + "/partners");
          await page.getByRole("link", { name: "Explore partnerships" }).click();
          await page.waitForURL(/#programmes$/);
          assert.equal(await page.locator(".pl-programmes article").count(), 3);
          assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
          assert.ok(await page.evaluate(() => document.querySelector(".pl-hero-art").complete && document.querySelector(".pl-hero-art").naturalWidth > 0));
          assert.match(await page.title(), /ACG Partners/);
          assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), "https://acgfunded.com/partners");

          const publicContent = await page.locator("body").innerText() + await page.locator('meta[name="description"]').getAttribute("content");
          assert.doesNotMatch(publicContent, /complimentary|free (?:account|challenge)|(?:\$|USD\s*)5[,.]?000|one free account|allocation quantit|confidential commercial agreement/i);
          assert.match(publicContent, /referral purchases and earnings are currently paused/i);
          assert.ok(tracked.filter(({ path }) => path.startsWith("/api/partners/")).every(({ path }) => ["/api/partners/release", "/api/partners/programmes"].includes(path)));
          if (device === "mobile" || device === "compact") {
            await page.getByLabel("On this page").click();
            await page.getByRole("navigation", { name: "Partners navigation" }).getByRole("link", { name: "Referral policy" }).click();
            await page.waitForURL(/#referral-policy$/);
            assert.equal(await page.locator(".pl-mobile-nav").getAttribute("open"), null);
          }
          await page.getByText("Illustrative commission", { exact: true }).waitFor();
          await page.evaluate(() => window.scrollTo(0, 0));
          if (device !== "compact") await screenshot(page, "partners-" + device + "-" + engine + ".png");

          const revenue = page.getByLabel("Eligible purchase revenue (USD)");
          await revenue.fill("1.99");
          await page.getByText("0.60 USD", { exact: true }).waitFor();
          await revenue.fill("3.123");
          await page.getByText("Enter a USD amount with up to two decimal places.").waitFor();
          await revenue.fill("1000.00");
          await page.getByText("300.00 USD", { exact: true }).waitFor();
          const policy = page.locator("#referral-policy");
          assert.equal(await policy.getByText("Referral purchases and earnings are currently paused.", { exact: true }).count(), 1);
          await page.getByRole("link", { name: "Partner Sign In" }).first().click();
          await page.waitForURL(/\/partners\/portal$/);
          await page.getByRole("heading", { name: "Log in to ACG" }).waitFor();
        });
      }

      console.log(engine + " — category-specific application submissions and closed intake");
      await useCase(browser, { mobile, allProgrammes: true }, async ({ page, tracked }) => {
        await page.goto(base + "/partners");
        const form = page.locator("#apply form");
        for (const [name, category, field, fieldLabel, submittedValue] of [
          ["Become an Institutional Partner", "INSTITUTIONAL", "studentCount", "Number of students", "20"],
          ["Affiliate Partners", "AFFILIATE", "promotionChannels", "Promotion channels", "Newsletter and community"],
          ["IB Partners", "IB", "brokerageDetails", "Brokerage and network details", "Independent trading network"],
        ]) {
          const cta = category === "INSTITUTIONAL"
            ? page.getByRole("link", { name })
            : page.locator(".pl-programme").filter({ has: page.getByRole("heading", { name }) }).getByRole("link", { name: "Register your interest" });
          await cta.click();
          await page.waitForURL(/#apply$/);
          assert.equal(await form.getByLabel("Programme", { exact: true }).inputValue(), category);
          assert.equal(await form.getByLabel(fieldLabel).count(), 1);
          await form.getByLabel("Full name").fill("Test Applicant");
          await form.getByLabel("Work email").fill("applicant@example.test");
          await form.getByLabel("Organisation name").fill("Example Trading Organisation");
          await form.getByLabel("Country or territory").selectOption({ label: "Portugal" });
          await form.getByLabel(fieldLabel).fill(submittedValue);
          await form.getByLabel("Tell us about your organisation").fill("A production-contract fixture submission.");
          await form.getByRole("button", { name: category === "INSTITUTIONAL" ? "Submit application" : "Register your interest" }).click();
          await page.getByText("ACG Funded has received your submission.", { exact: false }).waitFor();
          const application = tracked.filter(call => call.path.endsWith("/applications")).at(-1).body;
          assert.equal(application.category, category);
          assert.equal(application.business.countryCode, "PT");
          assert.equal(application.business[field], category === "INSTITUTIONAL" ? Number(submittedValue) : submittedValue);
          assert.deepEqual(Object.keys(application.business).sort(), ["countryCode", "description", "organisationName", field].sort());
          await page.getByRole("button", { name: "Submit another enquiry" }).click();
        }
      });
      await useCase(browser, { mobile }, async ({ page }) => {
        await page.goto(base + "/partners");
        await page.getByRole("heading", { name: "Find your partnership." }).waitFor();
        const ib = page.locator(".pl-programme").filter({ has: page.getByRole("heading", { name: "IB Partners" }) });
        await ib.getByText("Intake closed").waitFor();
        assert.equal(await ib.getByRole("link").count(), 0);
        const programme = page.getByLabel("Programme", { exact: true });
        assert.equal(await programme.locator('option[value="IB"]').getAttribute("disabled"), "");
        await page.getByLabel("Full name").fill("Draft Name");
        await programme.selectOption("AFFILIATE");
        await page.getByLabel("Promotion channels").waitFor();
        assert.equal(await page.getByLabel("Number of students").count(), 0);
        assert.equal(await page.getByLabel("Full name").inputValue(), "Draft Name");
      });
      await useCase(browser, { mobile, programsOff: true }, async ({ page }) => {
        await page.goto(base + "/partners");
        await page.getByText("Partnership programmes are currently unavailable.").waitFor();
        assert.equal(await page.getByRole("button", { name: "Submit application" }).count(), 0);
        await page.getByRole("link", { name: "ACG Funded home" }).first().click();
        await page.getByRole("heading", { name: /Prove your edge/ }).waitFor();
        assert.equal(new URL(page.url()).pathname, "/");
      });

      await useCase(browser, { mobile }, async ({ page, tracked }) => {
        await page.goto(base + "/r/redesign-fixture/instant", { waitUntil: "commit" });
        await page.getByRole("button", { name: /^Instant(?: |$)/, pressed: true }).waitFor();
        assert.equal(page.url(), base + "/#instant-accounts");
        assert.equal(await page.getByRole("region", { name: "Referral preference" }).count(), 0);
        assert.equal(tracked.some(call => call.path.includes("/api/partners/referrals/")), false);
      });
      if (publicOnly) {
        console.log(engine + " — passed public Partners");
        continue;
      }

      await useCase(browser, { mobile, aal: "aal2", portalMode: "campaigns-open" }, async ({ page }) => {
        await page.goto(base + "/admin?page=partners");
        await page.getByRole(mobile ? "button" : "row", { name: "Open Meridian Trading Institute details" }).filter({ visible: true }).click();
        await page.getByRole("navigation", { name: "Institutional administration" }).getByRole("button", { name: "Marketing" }).click();
        await page.getByText("New Challenge campaign", { exact: true }).click();
        const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Create campaign", exact: true }) });
        await form.getByLabel("1-Step account sizes in USD").fill("5000, 10000");
        await form.getByLabel("Approved discount (%)").fill("12.5");
        await form.getByLabel("Audience").selectOption("VERIFIED_CUSTOMERS");
        await form.getByLabel("Redemption capacity").fill("50");
        await form.getByLabel("Per-customer limit").fill("1");
        await form.getByLabel("Starts (local time)").fill("2099-12-01T10:00");
        await form.getByLabel("Ends (local time)").fill("2099-12-02T10:00");
        await form.getByLabel("Distribution").selectOption("VOUCHER");
        const campaign = page.waitForRequest(item => item.url().endsWith("/campaigns") && item.method() === "POST");
        await form.getByRole("button", { name: "Create campaign" }).click();
        const payload = (await campaign).postDataJSON();
        assert.deepEqual(payload.eligibleProducts, [{ productType: "CHALLENGE", productCode: "1step", accountSizes: [5000, 10000] }]);
        assert.equal(payload.discountBps, 1250);
        assert.equal(payload.distributionMode, "VOUCHER");
      });

      if (!mobile) {
        const profile = await mkdtemp(join(tmpdir(), "acg-referral-browser-"));
        try {
          await useCase(browserType, { persistent: profile, portalMode: "referral-on" }, async ({ page, tracked }) => {
            await page.goto(base + "/r/redesign-fixture/1-step", { waitUntil: "commit" });
            await page.getByRole("button", { name: /^1-Step(?: |$)/, pressed: true }).waitFor();
            assert.equal(page.url(), base + "/?account=1-step&partnerRef=redesign-fixture#challenges");
            await page.getByRole("button", { name: "Continue without saving" }).click();
            await page.waitForURL(base + "/?account=1-step#challenges");
            assert.equal(tracked.filter(call => call.method === "POST" && call.path.startsWith("/api/partners/referrals/")).length, 0);
            await page.goto(base + "/r/redesign-fixture/2-step", { waitUntil: "commit" });
            await page.getByRole("button", { name: /^2-Step(?: |$)/, pressed: true }).waitFor();
            assert.equal(page.url(), base + "/?account=2-step&partnerRef=redesign-fixture#challenges");
            await page.getByRole("button", { name: "Save referral" }).click();
            await page.waitForURL(base + "/?account=2-step#challenges");
            const consent = tracked.find(call => call.method === "POST" && call.path.startsWith("/api/partners/referrals/"));
            assert.equal(consent.body.consent, true);
            assert.match(consent.body.browserId, /^[a-f0-9-]{36}$/);
            assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("acg:partners-referral-v2")).attributionRef), "consented-fixture-referral");
          });
          await useCase(browserType, { persistent: profile, portalMode: "referral-on", aal: "aal2" }, async ({ page, tracked }) => {
            const registration = page.waitForResponse(item => item.url().endsWith("/api/partners/referral-registration"));
            await page.goto(base + "/auth/callback");
            assert.equal((await registration).status(), 200);
            assert.equal(tracked.find(call => call.path.endsWith("/referral-registration")).body.referralRef, "consented-fixture-referral");
            assert.ok(tracked.find(call => call.path.endsWith("/referral-registration")).headers.authorization);
            await page.goto(base + "/partners");
            await page.getByRole("button", { name: "Clear saved referral on this browser" }).click();
            assert.equal(await page.evaluate(() => localStorage.getItem("acg:partners-referral-v2")), null);
          });
        } finally { await rm(profile, { recursive: true, force: true, maxRetries: 3 }); }
      }

      console.log(engine + " — invitation MFA, scoped workspace tabs and returning session");
      await useCase(browser, { mobile, aal: "aal1", locked: true }, async ({ page, tracked }) => {
        await page.goto(base + "/partners/invitations#token=" + partnerToken);
        await page.getByRole("heading", { name: "Two-factor authentication" }).waitFor();
        await page.getByLabel("Six-digit verification code").fill("123456");
        await page.getByRole("button", { name: "Verify and continue" }).click();
        await page.getByLabel("I accept these partnership terms.").check();
        await page.getByRole("button", { name: "Accept terms and activate" }).click();
        await page.getByRole("heading", { name: "Partner Portal" }).waitFor();
        assert.ok(tracked.some(call => call.path.endsWith("/accept")));
        await page.getByRole("heading", { name: "Student allocations" }).waitFor();
        await page.getByRole("button", { name: "Invite students", exact: true }).click();
        await page.getByLabel("Distribution method").selectOption("link");
        await page.getByRole("button", { name: "Generate claim links" }).click();
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: "Download single-use links as CSV" }).click();
        assert.equal((await download).suggestedFilename(), "student-claim-links.csv");
        await page.getByRole("button", { name: "Close invite students" }).click();
        await screenshot(page, "claim-workspace-" + engine + ".png");
        await page.getByRole("link", { name: "Promote", exact: true }).click();
        assert.equal(await page.getByLabel("All accounts referral link", { exact: true }).inputValue(), base + "/r/example-trading-academy");
        assert.equal(await page.getByLabel("Instant Account referral link", { exact: true }).inputValue(), base + "/r/example-trading-academy/instant");
        assert.equal(await page.getByLabel("1-Step Challenge referral link", { exact: true }).inputValue(), base + "/r/example-trading-academy/1-step");
        assert.equal(await page.getByLabel("2-Step Challenge referral link", { exact: true }).inputValue(), base + "/r/example-trading-academy/2-step");
        await page.getByText("20%", { exact: true }).waitFor();
        await screenshot(page, "portal-promote-enabled-" + engine + ".png");
        await page.getByRole("link", { name: "Earn", exact: true }).click();
        await page.getByText("fixture-ledger", { exact: true }).waitFor();
        await page.reload();
        await page.getByText("fixture-ledger", { exact: true }).waitFor();
        const statement = page.waitForEvent("download");
        await page.getByRole("button", { name: "Download financial statement" }).click();
        assert.equal((await statement).suggestedFilename(), "partner-financial-statement.csv");
        await page.goBack();
        await page.getByRole("heading", { name: "Approved campaigns" }).waitFor();
      });
      await useCase(browser, { mobile, aal: "aal2" }, async ({ page, tracked }) => {
        await page.goto(base + "/partners/portal");
        await page.getByRole("heading", { name: "Partner Portal" }).waitFor();
        assert.equal(tracked.filter(call => call.path.includes("/factors/")).length, 0);
        assert.equal(await page.getByRole("link", { name: "Personal dashboard" }).count(), 1);
      });

      await useCase(browser, { mobile, aal: "aal1", locked: true, enroll: true }, async ({ page }) => {
        await page.goto(base + "/partners/portal");
        await page.getByRole("button", { name: "Set up authenticator" }).click();
        const qr = page.getByRole("img", { name: "Authenticator setup QR code" });
        await qr.waitFor();
        await qr.evaluate(element => element.decode());
        await page.getByLabel("Six-digit verification code").fill("123456");
        await page.getByRole("button", { name: "Verify and continue" }).click();
        await page.getByRole("heading", { name: "Partner Portal" }).waitFor();
      });
      await useCase(browser, { mobile, readOnly: true }, async ({ page, tracked }) => {
        await page.goto(base + "/partners/portal");
        await page.getByLabel("Email", { exact: true }).fill("tester@example.test");
        await page.getByLabel("Password", { exact: true }).fill("fixture-password");
        await page.getByRole("button", { name: "Log in", exact: true }).click();
        await page.getByText("fixture-ledger", { exact: true }).waitFor();
        assert.equal(await page.getByRole("link", { name: "Claim", exact: true }).count(), 0);
        assert.equal(await page.getByRole("link", { name: "Promote", exact: true }).count(), 0);
        assert.equal(await page.getByRole("button", { name: "Request withdrawal" }).count(), 0);
        assert.equal(tracked.some(call => call.path.endsWith("/commerce-metrics")), false);
      });
      console.log(engine + " — portal redesign, paused release and existing withdrawal operations");
      await useCase(browser, { mobile, aal: "aal2", portalMode: "paused" }, async ({ page, tracked }) => {
        await page.goto(base + "/partners/portal/" + partnerId + "?tab=claim");
        await page.getByRole("heading", { name: "Student claims" }).waitFor();
        await page.getByRole("button", { name: "Invite students", exact: true }).waitFor();
        await page.getByText("Available student benefits", { exact: true }).waitFor();
        await page.getByText("student-one@example.test", { exact: true }).waitFor();
        const viewportWidths = await page.evaluate(() => ({ actual: document.documentElement.scrollWidth, viewport: innerWidth }));
        assert.ok(viewportWidths.actual <= viewportWidths.viewport, JSON.stringify(viewportWidths));
        await screenshot(page, "portal-claim-" + engine + ".png");

        await page.getByRole("navigation", { name: "Partner workspace" }).getByRole("link", { name: "Promote", exact: true }).click();
        await page.getByText("Referrals are paused", { exact: true }).waitFor();
        assert.equal(await page.getByLabel("All accounts referral link").count(), 0);
        assert.equal(tracked.some(call => call.path.endsWith("/campaigns")), false);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await screenshot(page, "portal-promote-" + engine + ".png");

        await page.getByText("No approved assets on this page.").waitFor();
        await page.getByRole("navigation", { name: "Partner workspace" }).getByRole("link", { name: "Earn", exact: true }).click();
        await page.getByText("New earnings and withdrawals are paused", { exact: true }).waitFor();
        await page.getByText("fixture-ledger", { exact: true }).waitFor();
        const funnel = page.getByRole("region", { name: "Acquisition funnel" });
        await funnel.getByRole("heading", { name: "Referral links" }).waitFor();
        const today = new Date();
        today.setUTCDate(today.getUTCDate() - 3);
        const from = today.toISOString().slice(0, 10);
        await funnel.getByLabel("From").fill(from);
        const refreshed = page.waitForResponse(item => item.url().includes("/acquisition-funnel?from=" + from));
        await funnel.getByRole("button", { name: "Apply dates" }).click();
        assert.equal((await refreshed).status(), 200);
        await funnel.getByRole("heading", { name: "Institutional student claims" }).waitFor();
        if (outputs) await funnel.screenshot({ path: join(outputs, "acquisition-" + engine + ".png"), animations: "disabled" });
        assert.equal(await page.getByRole("button", { name: "Request withdrawal" }).count(), 0);
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await screenshot(page, "portal-earn-" + engine + ".png");
      });
      await useCase(browser, { mobile, aal: "aal2", portalMode: "claims-paused" }, async ({ page }) => {
        await page.goto(base + "/partners/portal/" + partnerId + "?tab=claim");
        await page.getByText("New student claims are paused", { exact: true }).waitFor();
        await page.getByRole("button", { name: "Revoke", exact: true }).waitFor();
        assert.equal(await page.getByRole("heading", { name: "Invite students" }).count(), 0);
      });
      await useCase(browser, { mobile, aal: "aal2", portalMode: "finance-open" }, async ({ page, tracked }) => {
        await page.goto(base + "/partners/portal/" + partnerId + "?tab=earn");
        await page.getByText("Manage settlement destination", { exact: false }).click();
        await page.getByRole("button", { name: "Save settlement destination" }).click();
        await page.getByText("Settlement destination updated.", { exact: true }).waitFor();
        await page.getByLabel("Amount in USD").fill("10.50");
        await page.getByRole("button", { name: "Request withdrawal", exact: true }).click();
        await page.getByText("Withdrawal requested.", { exact: true }).waitFor();
        assert.deepEqual(tracked.find(call => call.method === "PUT" && call.path.endsWith("/settlement-destinations")).body, { settlementRailRef: "fixture-rail" });
        const request = tracked.find(call => call.method === "POST" && call.path.endsWith("/settlements"));
        assert.deepEqual(request.body, { amountMinor: "1050", settlementRailRef: "fixture-rail" });
        assert.match(request.headers["idempotency-key"], /^[a-f0-9-]{36}$/);
      });
      console.log(engine + " — complimentary student activation and refresh recovery");
      await useCase(browser, { mobile, aal: "aal2" }, async ({ page, tracked }) => {
        await page.goto(base + "/partners/claims#token=" + studentToken);
        await page.getByText("Phase 1 profit target", { exact: true }).waitFor();
        await screenshot(page, "student-claim-" + engine + ".png");
        await page.getByLabel("I have read and accept the challenge rules.").check();
        await page.getByRole("button", { name: "Activate challenge" }).click();
        await page.getByText("Your claim has been accepted.", { exact: false }).waitFor();
        assert.equal(await page.getByRole("button", { name: "Start trading" }).count(), 0);
        await page.reload();
        await page.getByRole("button", { name: "Start trading" }).waitFor();
        assert.equal(tracked.filter(call => call.path.endsWith("/redeem")).length, 1);
        assert.equal(tracked.some(call => call.path.startsWith("/api/payments")), false);
      });

      console.log(engine + " — Super Admin intake and authoritative checkout fallback");
      await useCase(browser, { mobile, aal: "aal2", portalMode: "student-already-claimed" }, async ({ page, tracked }) => {
        await page.goto(base + "/partners/claims#token=" + studentToken);
        await page.getByText("This verified student has already claimed a complimentary Challenge in the Institutional Partnership Programme.", { exact: true }).waitFor();
        await page.getByRole("link", { name: "Open my dashboard" }).waitFor();
        assert.equal(await page.getByRole("button", { name: "Activate challenge" }).count(), 0);
        assert.equal(tracked.some(call => call.path.endsWith("/redeem")), false);
      });
      await useCase(browser, { mobile, aal: "aal2" }, async ({ page, tracked }) => {
        await page.goto(base + "/admin?page=partners");
        await page.getByRole("heading", { name: "Partner registry" }).waitFor();
        await page.getByText("103 partners", { exact: true }).waitFor();
        assert.equal(await page.getByLabel("Public slug", { exact: true }).count(), 0);
        await screenshot(page, "partners-admin-registry-" + engine + ".png");
        await page.getByRole("button", { name: "Next local page" }).click();
        await page.getByText("QA Institution 11", { exact: true }).filter({ visible: true }).waitFor();
        await page.getByLabel("Search partners").fill("Juniper");
        await page.getByText("1 partner", { exact: true }).waitFor();
        await page.getByText("Juniper Education Group", { exact: true }).filter({ visible: true }).waitFor();
        await page.getByLabel("Status", { exact: true }).selectOption("PENDING");
        await page.getByText("No partners match these filters.").waitFor();
        await page.getByLabel("Status", { exact: true }).selectOption("");
        await page.getByLabel("Search partners").fill("");

        await page.getByRole("button", { name: "New Partner" }).click();
        const provision = page.getByRole("dialog", { name: "New Partner" });
        assert.equal(await provision.locator("input").count(), 3);
        await provision.getByLabel("Institution name").fill("Élan Trading Academy");
        await provision.getByLabel("Contact name").fill("Alex Example");
        await provision.getByLabel("Email address").fill("elan@example.test");
        await screenshot(page, "partners-admin-drawer-" + engine + ".png", false);
        await provision.getByRole("button", { name: "Create & Send Invitation", exact: true }).click();
        await page.getByRole("heading", { name: "Élan Trading Academy" }).waitFor();
        await page.getByText("Owner invitation queued for elan@example.test.", { exact: true }).waitFor();
        const created = tracked.find(call => call.method === "POST" && call.path === "/api/admin/partners/institutions/invite");
        assert.deepEqual(created.body, { institutionName: "Élan Trading Academy", contactName: "Alex Example", email: "elan@example.test" });
        assert.ok(created.headers["idempotency-key"]);
        await page.getByRole("button", { name: "Partner registry" }).filter({ visible: true }).click();

        await page.getByRole("navigation", { name: "Partnership management sections" }).getByRole("button", { name: /Applications/ }).click();
        const reviewName = "Review Example Trading Academy";
        await page.getByRole(mobile ? "button" : "row", { name: reviewName }).filter({ visible: true }).click();
        await page.getByRole("heading", { name: "Review application" }).waitFor();
        await screenshot(page, "partners-admin-application-" + engine + ".png", false);
        await page.getByLabel("Decision").selectOption("IN_REVIEW");
        await page.getByLabel("Review note").fill("Validated by the contract fixture.");
        await page.getByRole("button", { name: "Record decision" }).click();
        await page.getByText("Application decision recorded.").waitFor();
        assert.equal(tracked.find(call => call.path.endsWith("/review")).body.status, "IN_REVIEW");
        await page.getByRole("navigation", { name: "Partnership management sections" }).getByRole("button", { name: "Partner registry" }).click();
        const openName = "Open Example Trading Academy details";
        await page.getByRole(mobile ? "button" : "row", { name: openName }).filter({ visible: true }).click();
        await page.getByRole("heading", { name: "Example Trading Academy" }).waitFor();
        await screenshot(page, "partners-admin-institution-" + engine + ".png");
        const institutionNavigation = page.getByRole("navigation", { name: "Institutional administration" });
        assert.deepEqual(await institutionNavigation.getByRole("button").allTextContents(), ["Overview", "Students", "Marketing", "Finance", "Analytics"]);
        const section = name => institutionNavigation.getByRole("button", { name, exact: true }).click();
        await section("Marketing");
        await page.getByText("Promotions are paused.", { exact: false }).waitFor();
        await section("Finance");
        await page.getByText("Commission processing is paused. New settlements are paused.", { exact: false }).waitFor();
        await page.getByRole("navigation", { name: "Finance sections" }).getByRole("button", { name: "Payout proof" }).click();
        await page.getByRole("heading", { name: "Certificate oversight" }).waitFor();
        await section("Overview");
        await page.getByRole("button", { name: /^Invitations/ }).click();
        await page.getByText("Advanced invitation options", { exact: true }).waitFor();
        await section("Analytics");
        const adminFunnel = page.getByRole("region", { name: "Acquisition funnel" });
        await adminFunnel.getByRole("heading", { name: "Referral links" }).waitFor();
        assert.ok(tracked.some(call => call.path.startsWith("/api/admin/partners/") && call.path.endsWith("/acquisition-funnel")));
        if (outputs) await adminFunnel.screenshot({ path: join(outputs, "admin-acquisition-" + engine + ".png"), animations: "disabled" });
        await section("Students");
        await page.getByText("Each verified student can claim one complimentary Challenge across all participating institutions.", { exact: true }).waitFor();
        await page.getByRole("heading", { name: "Allocate student accounts" }).waitFor();
        const standard = page.locator("form").filter({ has: page.getByRole("button", { name: "Create allocation", exact: true }) });
        assert.equal(await standard.locator("input,select").count(), 3);
        await standard.getByLabel("Number of accounts").fill("2");
        await standard.getByLabel("Claim expiry (local time)").fill("2099-12-02T10:00");
        const standardResponse = page.waitForResponse(response => response.url().endsWith("/student-allocations") && response.request().method() === "POST");
        await standard.getByRole("button", { name: "Create allocation", exact: true }).click();
        const approved = (await standardResponse).request().postDataJSON();
        assert.deepEqual(Object.keys(approved).sort(), ["expiresAt", "quantity", "studentOfferId"]);
        assert.equal(approved.studentOfferId, "fixture-offer");
        await page.getByText("Advanced custom allocation", { exact: true }).click();
        const allocation = page.locator("form").filter({ has: page.getByRole("button", { name: "Create student allocation" }) });
        for (const [field, value] of Object.entries({
          approvalEvidence: "internal-fixture", quantity: "1", startsAt: "2099-12-01T10:00", expiresAt: "2099-12-02T10:00",
          phase1ProfitTarget: "8", phase2ProfitTarget: "5", dailyLoss: "5", maxLoss: "10", minTradingDays: "4", profitSplit: "80",
        })) await allocation.locator('input[name="' + field + '"]').fill(value);
        for (const [field, value] of Object.entries({
          payoutFrequency: "Biweekly", newsTrading: "YES", weekendHolding: "NO",
        })) await allocation.locator('select[name="' + field + '"]').selectOption(value);
        await allocation.getByLabel("Email", { exact: true }).check();
        await Promise.all([
          page.waitForResponse(response => response.url().endsWith("/student-allocations") && response.request().method() === "POST"),
          allocation.getByRole("button", { name: "Create student allocation" }).click(),
        ]);
        const custom = tracked.find(call => call.method === "POST" && call.body?.challengeConfiguration).body;
        assert.equal(custom.challengeConfiguration.accountSize, 5000);
        assert.equal(Object.hasOwn(custom.eligibility, "duplicateScope"), false);
      });
      await useCase(browser, { mobile, aal: "aal2" }, async ({ page, tracked }) => {
        const quoteResponse = page.waitForResponse(response => new URL(response.url()).pathname === "/api/payments/upi/quote");
        await page.goto(base + "/fixture-payment");
        await page.getByRole("region", { name: "Institutional offer" }).waitFor();
        await quoteResponse;
        await page.getByText("40.00 USD", { exact: true }).waitFor();
        await page.getByRole("button", { name: /Pay .* with UPI/ }).waitFor();
        assert.equal(tracked.find(call => call.path === "/api/payments/upi/quote").body.quoteId, "signed-fixture-quote");
        await screenshot(page, "partner-checkout-" + engine + ".png");
      });
      await useCase(browser, { mobile, aal: "aal2", expired: true }, async ({ page, tracked }) => {
        await page.goto(base + "/fixture-payment");
        await page.getByText("This offer is exhausted.", { exact: true }).waitFor();
        assert.equal(tracked.some(call => call.path === "/api/payments/quote"), false);
        await page.getByRole("button", { name: "Review standard pricing" }).click();
        await page.getByText("Confirm standard pricing", { exact: true }).waitFor();
        assert.equal(await page.getByRole("button", { name: /Pay .* with UPI/ }).count(), 0);
        await page.getByRole("button", { name: "Accept current price" }).click();
        await page.getByRole("button", { name: /Pay .* with UPI/ }).waitFor();
      });
      await useCase(browser, { mobile, aal: "aal2" }, async ({ page, tracked }) => {
        await page.goto(base + "/fixture-instant");
        await page.getByText("Institutional discounts apply only to eligible Challenge products.", { exact: true }).waitFor();
        assert.equal(tracked.some(call => call.path.endsWith("/checkout/quote") || call.path.endsWith("/partner-quotes")), false);
        await page.getByRole("button", { name: "Review standard pricing" }).click();
        const pay = page.getByRole("button", { name: /Pay .*29[.,]25.* with USDT TRC20/ });
        await pay.waitFor();
        await page.getByRole("checkbox", { name: /I accept the Instant V5 customer terms/ }).check();
        const orderPath = "/api/instant/checkout/orders";
        const placed = page.waitForResponse(item => new URL(item.url()).pathname === orderPath && item.request().method() === "POST");
        await pay.click();
        assert.equal((await placed).status(), 201);
        const order = tracked.findLast(call => call.path === orderPath && call.method === "POST");
        assert.equal(order.body.priceUsdCents, 2925);
        assert.equal(order.body.referralRef, "fixture-referral");
        assert.equal(order.body.quoteId, undefined);
        assert.equal(tracked.some(call => call.path.endsWith("/partner-quotes")), false);
      });

      console.log(engine + " — passed");
    } finally { await browser.close(); }
  }
} finally { await server.close(); }

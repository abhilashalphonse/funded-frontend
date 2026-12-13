import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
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
const outputs = process.env.PARTNERS_EVIDENCE_DIR;
const publicOnly = process.env.PARTNERS_BROWSER_SCOPE === "public";
if (outputs) await mkdir(outputs, { recursive: true });

const server = await createServer({
  server: { host, port, strictPort: true },
  plugins: [{
    name: "partners-contract-fixture",
    configureServer(vite) {
      vite.middlewares.use((req, _res, next) => {
        if (/^\/(?:partners\/[^?]+|fixture-payment|admin)(?:\?|$)/.test(req.url)) {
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
const brand = { displayName: "Example Trading Academy", partnerId };
const verifiedFactor = { id: "fixture-factor", factor_type: "totp", status: "verified" };
const user = { id: ownerId, email: "tester@example.test", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, factors: [verifiedFactor] };

function session(aal) {
  const expiry = Math.floor(Date.now() / 1000) + 3600;
  const encoded = obj => Buffer.from(JSON.stringify(obj)).toString("base64url");
  return { access_token: encoded({ alg: "HS256" }) + "." + encoded({ sub: ownerId, aal, exp: expiry }) + ".fixture",
    refresh_token: "fixture-refresh", expires_at: expiry, expires_in: 3600, token_type: "bearer", user };
}

async function setup(browser, { mobile = false, aal, locked = false, enroll = false, readOnly = false, programsOff = false, expired = false, allProgrammes = false, viewport } = {}) {
  const context = await browser.newContext({ viewport: viewport ?? (mobile ? { width: 390, height: 844 } : { width: 1440, height: 1024 }), isMobile: mobile, hasTouch: mobile, acceptDownloads: true });
  const errors = [];
  const tracked = [];
  let statusReads = 0;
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
    tracked.push({ path, method: req.method(), body, headers });
    const data = (result, status = 200) => route.fulfill({ status, json: { success: true, data: result } });
    const error = (code, message, status = 404) => route.fulfill({ status, json: { success: false, code, message, retryable: false } });
    const paged = items => ({ items, pagination: { page: 1, totalPages: 1, total: items.length } });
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
      promotions: false, commerce: false, settlements: false, certificates: true,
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
      return data({ memberships: [{ ...brand, slug: "example-trading-academy", role: readOnly ? "FINANCE_VIEWER" : "OWNER",
        permissions: readOnly ? ["FINANCE_READ"] : ["CLAIM_READ", "CLAIM_MANAGE", "CAMPAIGN_READ", "FINANCE_READ", "ANALYTICS_READ", "WITHDRAWAL_REQUEST"] }] });
    }
    if (path === "/api/admin/partners/" + partnerId) return data({ ...brand, category: "INSTITUTIONAL", status: "PENDING" });
    if (path === "/api/admin/partners/" + partnerId + "/student-allocations" && post)
      return data({ allocationId, status: "ACTIVE" }, 201);
    if (path.endsWith("/student-allocations")) return data(paged([{ allocationId, status: "ACTIVE", expiresAt: future, quantity: 20, distribution: ["EMAIL", "LINK"], available: 9, reserved: 3, consumed: 8 }]));
    if (path.endsWith("/student-invitations/export")) return route.fulfill({ contentType: "text/csv", body: "invitationId,claimUrl\r\nexample,http://localhost/claim\r\n" });
    if (path.endsWith("/student-invitations")) return post
      ? data({ batchId: "fixture-batch", issued: 1, rejected: 0, results: [{ invitationId: "fixture-invitation", mode: body.mode, status: "ISSUED" }] }, 201)
      : data(paged([{ invitationId: "one", email: "test-student@example.test", status: "ISSUED", expiresAt: future }]));
    if (path.endsWith("/campaigns")) return data(paged([{ campaignId: "fixture-campaign", state: "ACTIVE", discountBps: 2000, quantity: 20, remaining: 12,
      startsAt: "2099-11-01T10:00:00.000Z", endsAt: future, eligibleProducts: [{ productType: "CHALLENGE", productCode: "2step", accountSize: 5000 }],
      distributionPath: "/r/example-trading-academy?campaignId=fixture-campaign" }]));
    if (path.endsWith("/commerce-metrics")) return data({ currency: "USD", grossRevenueMinor: "35000", confirmedOrders: 4, acquiredCustomers: 3 });
    if (path.endsWith("/commissions")) return data({ ...paged([{ entryId: "fixture-ledger", amountMinor: "1234", currency: "USD", clearanceState: "PENDING" }]), balances: { currency: "USD", scale: 2, pendingMinor: "1234", clearedMinor: "0", paidMinor: "0", availableMinor: "0" } });
    if (path.endsWith("/settlements")) return data(paged([]));
    if (path.endsWith("/financial-statement")) return route.fulfill({ contentType: "text/csv", body: "record_id\nfixture-ledger\n" });
    if (path === "/api/partners/claims/credential" && headers["x-partners-credential"] === studentToken) return data({
      ...brand, expiresAt: future, offerRevision: digest,
      offer: { step: "2step", accountSize: 5000, leverage: 100, rules: { phase1ProfitTarget: 8, phase2ProfitTarget: 5, dailyLoss: 5, maxLoss: 10, minTradingDays: 4 },
        commercial: { profitSplit: 80, payoutFrequency: "Biweekly", newsTrading: true, weekendHolding: false } },
    });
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
    if (path === "/api/admin/partners/" || path === "/api/admin/partners") {
      return data(paged([{ ...brand, category: "INSTITUTIONAL", legalName: "Example Trading Academy", status: "PENDING", slug: "example-trading-academy" }]));
    }
    if (path === "/api/admin/partners/applications") return data(paged([{ applicationId: "fixture-app", category: "INSTITUTIONAL", status: "SUBMITTED", business: { organisationName: "Example Trading Academy", countryCode: "PT", studentCount: 20 }, contact: { name: "Test Applicant", email: "applicant@example.test" } }]));
    if (path === "/api/admin/partners/applications/fixture-app/review") return data({ applicationId: "fixture-app", status: body.status });
    const promotion = { quoteId: "signed-fixture-quote", campaignId: "fixture-campaign", expiresAt: future, partner: brand,
      product: { accountSize: 5000, productCode: "2step", productType: "CHALLENGE", revision: "fixture-v1" },
      price: { standardMinor: 5000, discountMinor: 1000, amountMinor: 4000, currency: "USD" } };
    if (path === "/api/payments/partner-quotes") return expired ? error("PARTNER_CAMPAIGN_EXHAUSTED", "This offer is exhausted.", 409) : data(promotion, 201);
    if (path === "/api/payments/quote") return data({ amount: body.quoteId ? 40 : 50, currency: "USD", pricingVersion: "fixture-v1", ...(body.quoteId && { commerceQuote: promotion }) });
    if (path === "/api/payments/upi/quote") return data({ available: true, providerAmount: body.quoteId ? 3300 : 4000, quoteToken: "fixture-upi", expiresAt: Date.now() + 300000, ...(body.quoteId && { commerceQuote: promotion }) });
    return data({});
  });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(error));
  page.setDefaultTimeout(12000);
  return { context, page, tracked, errors };
}

async function screenshot(page, name) {
  if (outputs) await page.screenshot({ path: join(outputs, name), fullPage: true, animations: "disabled" });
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
        await page.goto(base + "/r/redesign-fixture");
        await page.getByRole("heading", { name: "Partner referrals are paused" }).waitFor();
        assert.equal(tracked.some(call => call.path.includes("/api/partners/referrals/")), false);
      });
      if (publicOnly) {
        console.log(engine + " — passed public Partners");
        continue;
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
        await page.getByLabel("Distribution method").selectOption("link");
        await page.getByRole("button", { name: "Generate claim links" }).click();
        const download = page.waitForEvent("download");
        await page.getByRole("button", { name: "Download single-use links as CSV" }).click();
        assert.equal((await download).suggestedFilename(), "student-claim-links.csv");
        await screenshot(page, "claim-workspace-" + engine + ".png");
        await page.getByRole("link", { name: "Promote", exact: true }).click();
        await page.getByText("20%", { exact: true }).waitFor();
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
      console.log(engine + " — complimentary student activation and refresh recovery");
      await useCase(browser, { mobile, aal: "aal2" }, async ({ page, tracked }) => {
        await page.goto(base + "/partners/claims#token=" + studentToken);
        await page.getByText("Phase 1 profit target", { exact: true }).waitFor();
        await screenshot(page, "student-claim-" + engine + ".png");
        await page.getByLabel("I have read and accept the challenge rules.").check();
        await page.getByRole("button", { name: "Claim my challenge" }).click();
        await page.getByText("Your claim has been accepted.", { exact: false }).waitFor();
        assert.equal(await page.getByRole("button", { name: "Start trading" }).count(), 0);
        await page.reload();
        await page.getByRole("button", { name: "Start trading" }).waitFor();
        assert.equal(tracked.filter(call => call.path.endsWith("/redeem")).length, 1);
        assert.equal(tracked.some(call => call.path.startsWith("/api/payments")), false);
      });

      console.log(engine + " — Super Admin intake and authoritative checkout fallback");
      await useCase(browser, { mobile, aal: "aal2" }, async ({ page, tracked }) => {
        await page.goto(base + "/admin?page=partners");
        await page.getByRole("heading", { name: "Example Trading Academy" }).waitFor();
        if (engine === "chromium") await screenshot(page, "partners-admin-chromium.png");
        await page.getByText("Review application", { exact: true }).click();
        await page.getByLabel("Decision").selectOption("IN_REVIEW");
        await page.getByLabel("Review note").fill("Validated by the contract fixture.");
        await Promise.all([
          page.waitForResponse(response => response.url().endsWith("/applications?page=1")),
          page.getByRole("button", { name: "Record decision" }).click(),
        ]);
        assert.equal(tracked.find(call => call.path.endsWith("/review")).body.status, "IN_REVIEW");
        await page.getByRole("button", { name: "Partner registry" }).click();
        await page.getByRole("button", { name: "Manage institution" }).click();
        await page.getByRole("button", { name: "Student allocations" }).click();
        await page.getByText("Prepare a student allocation", { exact: true }).click();
        const allocation = page.locator("form").filter({ has: page.getByRole("button", { name: "Create student allocation" }) });
        const accountSize = allocation.getByLabel("Approved 2-Step account size (USD)");
        assert.equal(await accountSize.inputValue(), "");
        await accountSize.fill("5000");
        for (const [field, value] of Object.entries({
          approvalReference: "internal-fixture", quantity: "1", startsAt: "2099-12-01T10:00", expiresAt: "2099-12-02T10:00",
          phase1ProfitTarget: "8", phase2ProfitTarget: "5", dailyLoss: "5", maxLoss: "10", minTradingDays: "4", profitSplit: "80",
        })) await allocation.locator('input[name="' + field + '"]').fill(value);
        for (const [field, value] of Object.entries({
          duplicateScope: "ALLOCATION", payoutFrequency: "Biweekly", newsTrading: "YES", weekendHolding: "NO",
        })) await allocation.locator('select[name="' + field + '"]').selectOption(value);
        await allocation.getByLabel("Email", { exact: true }).check();
        await Promise.all([
          page.waitForResponse(response => response.url().endsWith("/student-allocations") && response.request().method() === "POST"),
          allocation.getByRole("button", { name: "Create student allocation" }).click(),
        ]);
        assert.equal(tracked.find(call => call.method === "POST" && call.path.endsWith("/student-allocations")).body.challengeConfiguration.accountSize, 5000);
      });
      await useCase(browser, { mobile, aal: "aal2" }, async ({ page, tracked }) => {
        await page.goto(base + "/fixture-payment");
        await page.getByRole("region", { name: "Institutional offer" }).waitFor();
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

      console.log(engine + " — passed");
    } finally { await browser.close(); }
  }
} finally { await server.close(); }

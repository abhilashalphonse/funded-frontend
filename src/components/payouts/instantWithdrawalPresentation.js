export const instantLiveEnabled = import.meta.env?.VITE_INSTANT_LIVE_ENABLED === "true";
export const instantWithdrawalsEnabled = instantLiveEnabled || import.meta.env?.VITE_INSTANT_STAGING_WITHDRAWALS === "true";
export const instantRewardJourneyEnabled = instantLiveEnabled || import.meta.env?.VITE_INSTANT_STAGING_SINGLE_LAUNCH === "true" || import.meta.env?.VITE_INSTANT_STAGING_FULL_V5 === "true";

export const instantCertificateSessionKey = "acg:instantCertificate";

export function isInstantCertificateId(value) {
  return typeof value === "string" && /^instant-wd:[A-Za-z0-9_-]{1,96}$/.test(value);
}

export function instantCertificateUrl(certificateId, origin) {
  const url = new URL("/", origin);
  url.search = new URLSearchParams({ postPurchase: "dashboard", view: "payouts", certificate: certificateId });
  return url.href;
}

const whole = new Intl.NumberFormat("en-US");

export function withdrawalCents(value) {
  const parts = /^(\d{1,7})(?:\.(\d{1,2}))?$/.exec(value.trim());
  return parts ? BigInt(parts[1] + (parts[2] ?? "").padEnd(2, "0")).toString() : "0";
}

export function withdrawalUsd(cents) {
  const amount = BigInt(cents);
  return `$${whole.format(amount / 100n)}.${(amount % 100n).toString().padStart(2, "0")}`;
}

export function instantCertificateAmountUsd({ settlementCurrency, settlementCents, amountCents, feeCents }) {
  // SWIFT records the beneficiary's net USD. The other rails quote a
  // net USD value before converting it to the delivery currency.
  const netCents = settlementCurrency === "USD" && settlementCents != null
    ? settlementCents
    : BigInt(amountCents) - BigInt(feeCents);
  return withdrawalUsd(netCents);
}

export function withdrawalSettlement(details) {
  if (!details.method) return withdrawalUsdt(details.netUsdtUnits);
  if (details.settlementCents == null) return "USD quote pending";
  if (details.settlementCurrency === "INR") {
    return new Intl.NumberFormat("en-IN", {
      style: "currency", currency: "INR", minimumFractionDigits: 2, maximumFractionDigits: 2,
    }).format(Number(details.settlementCents) / 100);
  }
  return withdrawalUsd(details.settlementCents) + " USD";
}

export function withdrawalState(details) {
  if (details.status === "RESERVED" && details.method === "SWIFT" && !details.swiftQuoteAcceptedAt) {
    return details.settlementCents ? "Awaiting customer acceptance" : "Awaiting Finance USD quote";
  }
  if (details.status === "SUBMITTED" && details.method) return "Awaiting Finance receipt verification";
  return withdrawalStatus[details.status];
}

export function withdrawalUsdt(units) {
  const amount = BigInt(units);
  const fraction = (amount % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "").padEnd(2, "0");
  return `${whole.format(amount / 1_000_000n)}.${fraction} USDT`;
}

export function withdrawalNetwork(chainId) {
  return { mainnet: "TRON mainnet", shasta: "TRON Shasta", nile: "TRON Nile" }[chainId] || chainId;
}

export const withdrawalStatus = {
  WAITING_REWARD: "Reward settlement pending",
  RESERVED: "Awaiting Finance review",
  APPROVED: "Approved for payment",
  SUBMITTED: "Awaiting TRON confirmation",
  SETTLED: "Settled",
  REJECTED: "Rejected",
  REWARD_REJECTED: "Reward claim rejected",
};

export const rewardReviewReasons = {
  NO_VIOLATION: "No violation found",
  ACTIVITY_EXPLAINED: "Activity explained by the evidence",
  CROSS_ACCOUNT_HEDGING: "Cross-account hedging",
  COORDINATED_HEDGING: "Coordinated hedging",
  EXTERNAL_BROKER_HEDGING: "External broker hedging",
  COORDINATED_ABUSE: "Coordinated trading abuse",
  REJECTION_OVERTURNED: "Risk rejection overturned",
};

export function withdrawalGuaranteeMessage(guarantee) {
  if (guarantee.riskRejectedAt && guarantee.creditedAt) return "The posted $1,000 guarantee credit stays in ACG Rewards.";
  if (guarantee.creditedAt) return "The $1,000 guarantee was credited to ACG Rewards.";
  if (guarantee.confirmedAt) return "USDT receipt confirmed within 24 hours.";
  if (guarantee.ineligible) return "Ineligible for the $1,000 guarantee after a confirmed hedging or abuse violation.";
  const deadline = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(new Date(guarantee.deadlineAt));
  return `24-hour guarantee deadline · ${deadline}`;
}

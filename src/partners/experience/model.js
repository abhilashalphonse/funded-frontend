export const programmes = [
  { id: "INSTITUTIONAL", name: "Institutional Partners", audience: "Trading academies and education providers", description: "Give students an approved complimentary $5,000 2-Step Flagship Challenge. Distribute institution-branded promotions and track student progression in the Partner Portal.", benefit: "Complimentary $5,000 2-Step student benefit", field: "studentCount", fieldLabel: "Number of students", action: "Apply as an institution" },
  { id: "AFFILIATE", name: "Affiliate Partners", audience: "Creators, publishers and communities", description: "Apply to introduce your audience to ACG Funded through eligible referrals. Affiliate operations open in a later release.", benefit: "Eligible customer referrals", field: "promotionChannels", fieldLabel: "Promotion channels", action: "Register affiliate interest" },
  { id: "IB", name: "IB Partners", audience: "Introducing brokers and broker networks", description: "Register your interest in referring eligible customers to ACG Funded. IB operations open in a later release.", benefit: "Eligible customer referrals", field: "brokerageDetails", fieldLabel: "Brokerage and network details", action: "Register IB interest" },
];

export const roles = ["OWNER", "CAMPAIGN_DISTRIBUTOR", "FINANCE_VIEWER"];
export const pathPart = value => encodeURIComponent(value);
export const portalPath = id => "/portal/institutions/" + pathPart(id);
export const workspaceHref = (id, tab) => "/partners/portal" + (id ? "/" + pathPart(id) : "") + (tab ? "?tab=" + tab : "");

export function label(value) {
  return typeof value === "string" ? value.toLowerCase().replaceAll("_", " ").replace(/^./, c => c.toUpperCase()) : "Unavailable";
}

export function dateTime(value) {
  const date = value && new Date(value);
  return date && Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date) : "Unavailable";
}

export function moneyMinor(amount, currency, scale = currency === "USDT" ? undefined : 2) {
  if (!Number.isInteger(scale) || scale < 0 || scale > 18 || !/^[A-Z]{3,4}$/.test(currency || "")) return "Unavailable";
  if (typeof amount === "number" && !Number.isSafeInteger(amount)) return "Unavailable";
  if (!/^-?\d+$/.test(String(amount))) return "Unavailable";
  const negative = String(amount).startsWith("-");
  const digits = String(amount).replace(/^-/, "").padStart(scale + 1, "0");
  const whole = scale ? digits.slice(0, -scale) : digits;
  const fraction = scale ? "." + digits.slice(-scale) : "";
  return (negative ? "−" : "") + new Intl.NumberFormat().format(BigInt(whole)) + fraction + " " + currency;
}

export function safeLink(value) {
  if (typeof value !== "string" || !value) return null;
  try {
    const url = new URL(value, typeof location === "undefined" ? "https://local.invalid" : location.origin);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    if (value.startsWith("/") && !value.startsWith("//") && !value.includes("\\")) return value;
    return /^https?:\/\//i.test(value) ? url.href : null;
  } catch {
    return null;
  }
}

export function estimateCommission(input, bps) {
  if (bps !== 3000 || !/^\d{1,12}(?:\.\d{1,2})?$/.test(input)) return null;
  const [whole, fraction = ""] = input.split(".");
  const cents = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, "0"));
  return (cents * BigInt(bps) + 5000n) / 10000n;
}

export function applicationPayload(programme, form) {
  const { field } = programme;
  const read = name => String(form.get(name) || "").trim();
  return {
    category: programme.id,
    contact: { name: read("name"), email: read("email") },
    business: {
      organisationName: read("organisationName"),
      countryCode: read("countryCode").toUpperCase(),
      website: read("website") || undefined,
      description: read("description"),
      [field]: field === "studentCount" ? Number(read(field)) : read(field),
    },
    fax: String(form.get("fax") || ""),
  };
}

export function parseRoster(input) {
  const rows = input.replace(/^\uFEFF/, "").split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  if (/^email$/i.test(rows[0]?.replace(/^"|"$/g, ""))) rows.shift();
  if (!rows.length || rows.length > 100) throw new Error("Enter between 1 and 100 email addresses.");
  const emails = rows.map(row => row.replace(/^"|"$/g, "").trim().toLowerCase());
  if (emails.some(email => email.length > 254 || !/^[^\s,;"@]+@[^\s,;"@]+\.[^\s,;"@]+$/.test(email))) {
    throw new Error("Use one valid email address per line. CSV files must contain a single Email column.");
  }
  if (new Set(emails).size !== emails.length) throw new Error("Each email address must appear once.");
  return emails.map(email => ({ email }));
}

export function csvCell(value) {
  const text = String(value ?? "");
  return '"' + (/^[\s]*[=+@-]|^[\t\r\n]/.test(text) ? "'" : "") + text.replaceAll('"', '""') + '"';
}

export function isProvisioned(redemption) {
  return redemption?.state === "ACTIVE" && typeof redemption.accountId === "string" && Boolean(redemption.accountId);
}

export function fragmentToken(hash) {
  const values = new URLSearchParams(hash.replace(/^#/, "")).getAll("token");
  return values.length === 1 && /^[A-Za-z0-9_-]{43}$/.test(values[0]) ? values[0] : null;
}

export function minorUnits(input, scale = 2) {
  if (typeof input !== "string" || !/^\d{1,12}(?:\.\d+)?$/.test(input)) return null;
  const [whole, fraction = ""] = input.split(".");
  if (fraction.length > scale) return null;
  return String(BigInt(whole + fraction.padEnd(scale, "0")));
}

export function canReadAgreement(agreement) {
  return Boolean(agreement?.documentText || safeLink(agreement?.documentUrl || agreement?.documentReference));
}

export function records(data) {
  return Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : null;
}

export function financialAmount(value) {
  if (!value) return "Unavailable";
  return moneyMinor(value.amountMinor ?? value.amountAtomic, value.currency, value.scale);
}

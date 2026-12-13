import { getAnalyticsSessionId } from "../../utils/analytics.js";

const apiUrl = (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "");

export async function launchTrader(accountId, getAccessToken) {
  const traderWindow = window.open(new URL("/trader-launching", window.location.origin).href, "_blank");
  if (!traderWindow) throw new Error("Your browser blocked the ACG Trader tab. Allow pop-ups for ACG Funded and try again.");
  try {
    traderWindow.opener = null;
    const token = await getAccessToken();
    if (!token) throw new Error("Your ACG Funded session has expired.");
    const response = await fetch(apiUrl + "/api/customer/accounts/" + encodeURIComponent(accountId) + "/trading-launch", {
      method: "POST",
      headers: { Authorization: "Bearer " + token, "x-acg-session-id": getAnalyticsSessionId() },
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload?.data?.launchUrl) throw new Error(payload?.message || "Unable to open ACG Trader.");
    const url = new URL(payload.data.launchUrl, window.location.origin);
    if (!(url.searchParams.get("ticket") || url.searchParams.get("acg_ticket")) || !["https:", "http:"].includes(url.protocol) || url.username || url.password) {
      throw new Error("ACG Trader launch session is missing a valid federation ticket.");
    }
    traderWindow.location.replace(url.href);
  } catch (error) {
    if (!traderWindow.closed) traderWindow.close();
    throw error;
  }
}

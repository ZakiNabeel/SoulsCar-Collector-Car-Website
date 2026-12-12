// Talks to the Google Apps Script web app that writes to the SoulCars sheet
// (see apps-script/SoulCars-Listings.gs). The site itself only has a read-only
// Sheets API key, so every write goes through this script.
//
// The whole automatic-listings flow is off until LISTINGS_SCRIPT_URL and
// LISTINGS_SCRIPT_SECRET are set; the Sell a Car form then keeps emailing
// listings exactly as before.

export function listingsEnabled(): boolean {
  return Boolean(
    process.env.LISTINGS_SCRIPT_URL?.trim() && process.env.LISTINGS_SCRIPT_SECRET?.trim(),
  );
}

export class ScriptError extends Error {}

export async function callScript<T = Record<string, unknown>>(
  action: string,
  payload: Record<string, unknown> = {},
): Promise<T> {
  const url = process.env.LISTINGS_SCRIPT_URL?.trim();
  const secret = process.env.LISTINGS_SCRIPT_SECRET?.trim();
  if (!url || !secret) throw new ScriptError("Listings script is not configured");

  // Apps Script answers a POST with a redirect to the result; fetch follows it.
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ ...payload, action, secret }),
    redirect: "follow",
    cache: "no-store",
  });
  const text = await res.text();
  let json: { ok?: boolean; error?: string } & Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    console.error("Listings script returned non-JSON", res.status, text.slice(0, 300));
    throw new ScriptError("Listings script returned an unexpected response");
  }
  if (!json.ok) {
    console.error("Listings script error", action, json.error);
    throw new ScriptError(json.error || "Listings script failed");
  }
  return json as T;
}

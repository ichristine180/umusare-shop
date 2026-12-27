import { expireUnpaid } from "./orders";
import { checkMoney } from "./payments";
import { sendDueAlerts } from "./whatsapp";

const upkeep = globalThis as unknown as { __upkeepAt?: number };
/**
 * Releases unpaid clothes, asks about waiting payments and retries WhatsApp alerts, at most every 30 seconds, so
 * the app needs no scheduled job. Hosting may pause the server once a page has answered, so the
 * background checks (api/pulse, api/track) wait for this. Pages do not, to stay fast.
 */
export async function runUpkeep() {
  if (Date.now() - (upkeep.__upkeepAt ?? 0) < 30_000) return;
  upkeep.__upkeepAt = Date.now();
  const done = await Promise.allSettled([expireUnpaid(), checkMoney(), sendDueAlerts()]);
  for (const r of done) if (r.status === "rejected") console.error("Upkeep failed", r.reason);
}

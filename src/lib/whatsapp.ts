import type { Transaction } from "firebase-admin/firestore";
import { db } from "./firebase";
import { itemLabel, orderNo, rwf, showPhone } from "./format";
import type { NewOrderDoc, Order } from "./orders";

export const whatsappConnected = () =>
  Boolean(process.env.WHATSAPP_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

// WhatsApp rejects template values that contain new lines, tabs or long runs of spaces.
const clean = (s: string, max = 300) => s.replace(/\s+/g, " ").trim().slice(0, max) || "-";

/** Values for the template described in the README, in order. */
export function paidOrderParams(o: Order | NewOrderDoc) {
  return [
    orderNo(o.number), o.items.map(itemLabel).join("; "), rwf(o.total),
    o.customer_name, showPhone(o.customer_phone), o.address,
  ].map((s) => clean(s));
}

export type Alert = {
  shop_id: string; to: string; params: string[]; attempts: number; next_at: number; error: string | null;
  status: "pending" | "sent" | "failed" | "not_connected";
};
const alerts = () => db().collection("alerts");
export const alertFor = async (orderId: string) => (await alerts().doc(orderId).get()).data() as Alert | undefined;

/** Saved together with the payment, so an alert is never lost if WhatsApp or the server is down. */
export function queueAlert(tx: Transaction | null, id: string, shopId: string, to: string, params: string[]) {
  const alert: Alert = {
    shop_id: shopId, to, params, attempts: 0, next_at: Date.now(), error: null,
    status: whatsappConnected() ? "pending" : "not_connected",
  };
  return tx ? void tx.set(alerts().doc(id), alert) : alerts().doc(id).set(alert).then(() => {});
}

const RETRY_MINUTES = [1, 5, 15, 60, 240];

export async function sendDueAlerts() {
  if (!whatsappConnected()) return;
  const due = await alerts().where("status", "==", "pending").where("next_at", "<=", Date.now()).orderBy("next_at").limit(20).get();
  await Promise.all(due.docs.map((d) => sendAlert(d.id)));
}

/** Sends one alert if it is due. Two servers can never send the same one at the same time. */
export async function sendAlert(id: string) {
  const ref = alerts().doc(id);
  const alert = await db().runTransaction(async (tx) => {
    const a = (await tx.get(ref)).data() as Alert | undefined;
    if (!a || a.status !== "pending" || a.next_at > Date.now()) return null;
    // Moving next_at claims it. If this server dies halfway, it is simply due again later.
    const wait = RETRY_MINUTES[a.attempts] ?? RETRY_MINUTES.at(-1)!;
    tx.update(ref, { attempts: a.attempts + 1, next_at: Date.now() + wait * 60_000 });
    return { ...a, attempts: a.attempts + 1 };
  });
  if (!alert) return;
  const error = await send(alert.to, alert.params).catch((e: Error) => e.message);
  if (error) console.error(`WhatsApp alert ${id} failed: ${error}`);
  await ref.update(error
    ? { error, status: alert.attempts >= RETRY_MINUTES.length ? "failed" : "pending" } : { error: null, status: "sent" });
}

/** Returns an error message, or null when WhatsApp accepted the message. */
async function send(to: string, params: string[]): Promise<string | null> {
  const version = process.env.WHATSAPP_API_VERSION || "v26.0";
  const res = await fetch(`https://graph.facebook.com/${version}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
    method: "POST",
    signal: AbortSignal.timeout(15_000),
    headers: { Authorization: `Bearer ${process.env.WHATSAPP_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", recipient_type: "individual", to, type: "template",
      template: {
        name: process.env.WHATSAPP_TEMPLATE || "new_paid_order",
        language: { code: process.env.WHATSAPP_TEMPLATE_LANG || "en" },
        components: [{ type: "body", parameters: params.map((text) => ({ type: "text", text })) }],
      },
    }),
  });
  if (res.ok) return null;
  const body = await res.json().catch(() => null);
  return body?.error?.message ?? `WhatsApp answered ${res.status}`;
}

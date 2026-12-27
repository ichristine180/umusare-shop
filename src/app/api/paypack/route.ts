import { paypackSays } from "@/lib/payments";
import { readWebhook } from "@/lib/paypack";

/** Paypack looks whether this address answers before it sends a message. */
export const HEAD = () => new Response(null);

/** Paypack calls this when a payment ends. The signature proves that it is Paypack. */
export async function POST(req: Request) {
  const event = readWebhook(await req.text(), req.headers.get("x-paypack-signature"));
  if (!event) return new Response("Wrong signature", { status: 401 });
  await paypackSays(event);
  return new Response("OK");
}

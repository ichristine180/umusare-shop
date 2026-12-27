import type { Order } from "./orders";

/**
 * Where real payments plug in.
 *
 * To connect the existing Paypack service:
 *  1. Add a provider here whose requestPayment() asks that service to send the MoMo/Airtel prompt.
 *  2. Add a webhook route that checks the service's signature, then calls
 *     markPaid(orderId, { ref, amount }) from ./orders. markPaid is safe to call twice.
 *  3. Set PAYMENT_PROVIDER to the new name. The pretend button disappears by itself.
 */
export interface PaymentProvider {
  requestPayment(order: Order, payerPhone: string): Promise<{ ref: string }>;
}

const providers: Record<string, PaymentProvider> = {
  mock: { requestPayment: async (order) => ({ ref: `TEST-${order.id}` }) },
};

export const isTestPayment = () => (process.env.PAYMENT_PROVIDER || "mock") === "mock";

export function paymentProvider(): PaymentProvider {
  const name = process.env.PAYMENT_PROVIDER || "mock";
  const p = providers[name];
  if (!p) throw new Error(`Unknown PAYMENT_PROVIDER "${name}"`);
  return p;
}

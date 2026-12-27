/**
 * Paypack keeps a share of every payment. The customer pays half of it on top of the order, and the rest comes out of
 * what the shop gets. Paypack's fee for sending the shop its money is ours.
 */
export const PAYPACK_PERCENT = 2.5;
const CUSTOMER_PERCENT = 1.25;

export const percentOf = (amount: number, percent: number) => Math.ceil(Number(((amount * percent) / 100).toFixed(6)));
export const customerFee = (amount: number) => percentOf(amount, CUSTOMER_PERCENT);

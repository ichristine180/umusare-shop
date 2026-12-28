import { rwandaPhone, showPhone } from "./format";

/** Reads what the owner typed: a MoMoPay code, or a phone number. Returns null when it is neither. */
export function momoCode(input: string): string | null {
  const phone = rwandaPhone(input);
  if (phone) return phone;
  const code = input.replace(/\s/g, "");
  return /^\d{3,8}$/.test(code) ? code : null;
}
export const showMomo = (code: string) => (rwandaPhone(code) ? showPhone(code) : code);

/** The code that opens the payment on an MTN phone, with the amount filled in. The customer still enters the PIN. */
export function momoDial(code: string, amount: number): string | null {
  const phone = rwandaPhone(code);
  if (!phone) return `*182*8*1*${code}*${amount}#`;
  return /^2507[89]/.test(phone) ? `*182*1*1*0${phone.slice(3)}*${amount}#` : null;
}

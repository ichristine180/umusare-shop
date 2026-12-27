import { UserError } from "./user-error";

/** Runs an action body and turns expected problems into a message for the form. */
export async function guard<T>(fn: () => T | Promise<T>): Promise<T | { error: string }> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof UserError) return { error: e.message };
    throw e;
  }
}
export const text = (d: FormData, k: string, max = 200) => String(d.get(k) ?? "").trim().slice(0, max);

export function wholeNumber(d: FormData, k: string, label: string, min: number, max: number) {
  const n = Number(text(d, k).replace(/[\s,]/g, ""));
  if (!Number.isInteger(n) || n < min || n > max || text(d, k) === "")
    throw new UserError(`${label} must be a whole number from ${min.toLocaleString("en-US")} to ${max.toLocaleString("en-US")}.`);
  return n;
}

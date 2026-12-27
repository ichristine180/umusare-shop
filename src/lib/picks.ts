/**
 * A link to several chosen items holds the first characters of each id. The app no longer makes these links, because
 * WhatsApp posts one as a single status, but links already shared must keep opening.
 */
const MAX_PICKS = 30;
const code = (id: string) => id.slice(0, 6);

export const isPicks = (codes: string) => /^\w{1,6}(-\w{1,6})*$/.test(codes) && codes.length <= MAX_PICKS * 7;

/** The chosen items that are still in the list, in the order of the link. */
export function pickFrom<T extends { id: string }>(products: T[], codes: string): T[] {
  if (!isPicks(codes)) return [];
  return [...new Set(codes.split("-"))].flatMap((c) => products.filter((p) => code(p.id) === c));
}

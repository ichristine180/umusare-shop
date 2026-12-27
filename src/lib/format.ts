export const rwf = (n: number) => `${n.toLocaleString("en-US")} RWF`;
export const orderNo = (n: number) => `#${String(n).padStart(3, "0")}`;

/** Accepts 078…, 78…, +25078…, with spaces. Returns 2507XXXXXXXX, or null if it isn't a Rwandan mobile. */
export function rwandaPhone(input: string): string | null {
  let d = input.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 10 && d.startsWith("0")) d = "250" + d.slice(1);
  if (d.length === 9) d = "250" + d;
  return /^2507[2389]\d{7}$/.test(d) ? d : null;
}
export const showPhone = (p: string) =>
  p.startsWith("250") ? `0${p.slice(3, 6)} ${p.slice(6, 9)} ${p.slice(9)}` : `+${p}`;

/** Finds an order by its number (12, 012, #12) or by the customer's phone, whole or at least 4 digits of it. */
export function matchesOrder(o: { number: number; customer_phone: string }, words: string) {
  const text = words.trim();
  if (/[^\d\s#+().-]/.test(text)) return false;
  const digits = text.replace(/\D/g, "");
  if (!digits) return false;
  if (Number(digits) === o.number && digits.length < 8) return true;
  if (text.startsWith("#")) return false;
  const local = digits.replace(/^(00)?250/, "0");
  return local.length >= 4 && o.customer_phone.replace(/^250/, "0").includes(local);
}

export const waLink = (phone: string, text = "") =>
  `https://wa.me/${phone}${text ? `?text=${encodeURIComponent(text)}` : ""}`;

export const mapsLink = (o: { dest: { lat: number; lng: number } | null; address: string }) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
    o.dest ? `${o.dest.lat},${o.dest.lng}` : `${o.address}, Rwanda`)}`;

export function ago(ms: number, now = Date.now()) {
  const m = Math.floor((now - ms) / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return h === 1 ? "1 hour ago" : `${h} hours ago`;
  const d = Math.floor(h / 24);
  return d === 1 ? "1 day ago" : `${d} days ago`;
}
export const when = (ms: number) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Kigali", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
  }).format(ms);

export const itemLabel = (i: { name: string; size: string; colour: string; qty: number }) =>
  `${i.qty > 1 ? `${i.qty} × ` : ""}${[i.name, i.size, i.colour].filter(Boolean).join(", ")}`;

export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

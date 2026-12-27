"use client";
import { useCallback, useEffect, useRef, useState } from "react";

export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

/** Opens the phone's share sheet (WhatsApp status included), or WhatsApp itself when there is none. */
export function ShareButton({ url, text, label = "Share on WhatsApp", className = "btn-line w-full" }: {
  url: string; text: string; label?: string; className?: string;
}) {
  return (
    <button type="button" className={className} onClick={async () => {
      if (navigator.share) {
        try { await navigator.share({ text, url }); return; }
        catch (e) { if ((e as Error).name === "AbortError") return; }
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank", "noopener");
    }}>{label}</button>
  );
}

/**
 * Shares an item's photo. WhatsApp decides what to do with words sent beside a photo, and on iPhones they can
 * push the photo out, so there the photo goes alone. The words and link are copied too, ready to paste.
 */
export function SharePhoto({ photo, name, text, url, className = "btn-line w-full" }: {
  photo: string; name: string; text: string; url: string; className?: string;
}) {
  const file = useRef<Promise<File | null>>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const load = useCallback(() => file.current ??= fetch(photo).then(async (r) => {
    if (!r.ok) throw new Error(`Photo answered ${r.status}`);
    const b = await r.blob();
    return new File([b], `${name.replace(/[^\p{L}\p{N}]+/gu, "-") || "photo"}.${b.type === "image/webp" ? "webp" : "jpg"}`, { type: b.type });
  }).catch(() => { file.current = null; return null; }), [photo, name]);
  // Phones only open the share sheet right after a tap, so the photo has to be here already.
  useEffect(() => { void load(); }, [load]);

  async function share() {
    setBusy(true); setNote("");
    const words = `${text} ${url}`;
    const copied = await navigator.clipboard?.writeText(words).then(() => true, () => false) ?? false;
    const f = await load();
    setBusy(false);
    if (!f) return setNote("The photo did not load. Check your internet and tap again.");
    const iPhone = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
    const data: ShareData = iPhone ? { files: [f] } : { files: [f], text: words };
    if (!navigator.canShare?.(data)) return setNote("This browser can't share photos. Use \"Share the link only\".");
    if (copied) setNote("The price and link are copied. If they are missing in WhatsApp, paste them as the caption.");
    try { await navigator.share(data); }
    catch (e) { if ((e as Error).name !== "AbortError") setNote("The photo is ready. Tap the button again."); }
  }
  return (
    <div>
      <button type="button" className={className} disabled={busy} onClick={share}>{busy ? "Getting the photo…" : "Share photo on WhatsApp"}</button>
      <p className="hint" aria-live="polite">{note || "The price and link are copied, so you can paste them as the caption."}</p>
      <ShareButton url={url} text={text} label="Share the link only" className="min-h-11 w-full text-soft underline" />
    </div>
  );
}

/** Optional exact position, sent along with the form it sits in. */
export function LocationField() {
  const [pos, setPos] = useState<{ lat: number; lng: number } | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  function find() {
    if (!navigator.geolocation) return setMsg("This phone can't share its location. The address is enough.");
    setBusy(true); setMsg("");
    navigator.geolocation.getCurrentPosition(
      (p) => { setPos({ lat: p.coords.latitude, lng: p.coords.longitude }); setBusy(false); },
      () => { setBusy(false); setMsg("Location is off or not allowed. That's fine, the address is enough."); },
      { enableHighAccuracy: true, timeout: 15000 });
  }
  return (
    <div>
      <input type="hidden" name="lat" value={pos?.lat ?? ""} />
      <input type="hidden" name="lng" value={pos?.lng ?? ""} />
      {pos ? (
        <p className="flex min-h-12 items-center justify-between rounded-md bg-good-soft px-4 font-medium text-good">
          Exact location added
          <button type="button" className="min-h-11 px-2 underline" onClick={() => setPos(null)}>Remove</button>
        </p>
      ) : (
        <button type="button" className="btn-line w-full" onClick={find} disabled={busy}>
          {busy ? "Finding you…" : "Add my exact location"}
        </button>
      )}
      <p className="hint" aria-live="polite">{msg || "Only if you are at the delivery place now. It helps the rider find you."}</p>
    </div>
  );
}

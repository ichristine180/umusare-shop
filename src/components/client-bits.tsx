"use client";
import { useEffect, useState } from "react";

export function RegisterSW() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}

/** Opens the phone's share sheet (WhatsApp status included), or WhatsApp itself when there is none. */
export function ShareButton({ url, text, label = "Share on WhatsApp", className = "btn-line w-full", onShared }: {
  url: string; text: string; label?: string; className?: string; onShared?: () => void;
}) {
  return (
    <button type="button" className={className} onClick={async () => {
      if (navigator.share) {
        try { await navigator.share({ text, url }); onShared?.(); return; }
        catch (e) { if (["AbortError", "InvalidStateError"].includes((e as Error).name)) return; } // closed, or already open
      }
      window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, "_blank", "noopener");
      onShared?.();
    }}>{label}</button>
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

"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

type State = "asking" | "on" | "refused" | "no_signal" | "offline";
const SEND_EVERY = 8000;

/**
 * Sends the rider's position while this page is open. Browsers stop giving a web page the position
 * once the screen is off or another app is in front, so we keep the screen on and say so plainly.
 */
export function ShareLocation({ token }: { token: string }) {
  const router = useRouter();
  const [state, setState] = useState<State>("asking");
  const [attempt, setAttempt] = useState(0);
  const lastSent = useRef(0);

  useEffect(() => {
    if (!navigator.geolocation) return setState("refused");
    let stopped = false;
    let lock: WakeLockSentinel | null = null;
    const keepAwake = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock?.request("screen");
        if (stopped) void next?.release(); else lock = next ?? null;
      } catch { /* low battery mode can refuse this */ }
    };
    const watch = navigator.geolocation.watchPosition(async (p) => {
      if (Date.now() - lastSent.current < SEND_EVERY) return;
      lastSent.current = Date.now();
      try {
        const r = await fetch(`/api/ride/${token}`, {
          method: "POST", headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy }),
        });
        if (stopped) return;
        if (r.status === 410) { navigator.geolocation.clearWatch(watch); router.refresh(); }
        else setState(r.ok ? "on" : "offline");
      } catch { if (!stopped) setState("offline"); }
    }, (e) => setState(e.code === e.PERMISSION_DENIED ? "refused" : "no_signal"),
    { enableHighAccuracy: true, maximumAge: 5000, timeout: 30_000 });
    void keepAwake();
    document.addEventListener("visibilitychange", keepAwake);
    return () => {
      stopped = true;
      navigator.geolocation.clearWatch(watch);
      document.removeEventListener("visibilitychange", keepAwake);
      void lock?.release();
    };
  }, [token, router, attempt]);

  const text = {
    asking: "Getting your location. Tap Allow if your phone asks.",
    on: "Sharing your location",
    refused: "Location is not allowed, so the customer can't see you. Allow it in your phone's browser settings, then try again.",
    no_signal: "Looking for GPS. It works better outside.",
    offline: "No internet. We'll keep trying.",
  }[state];
  return (
    <section aria-live="polite" className={`rounded-lg p-4 ${state === "on" ? "bg-good-soft" : state === "refused" ? "bg-alert-soft" : "bg-peach"}`}>
      <p className="text-lg font-bold">{text}</p>
      {state === "refused"
        ? <button type="button" className="btn-line mt-3" onClick={() => { setState("asking"); setAttempt(attempt + 1); }}>Try again</button>
        : <p className="mt-1">Keep this page open. Sharing pauses when you lock the phone or use another app, and starts again when you come back.</p>}
    </section>
  );
}

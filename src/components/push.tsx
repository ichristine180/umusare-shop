"use client";
import { useEffect, useState, type ReactNode } from "react";

type State = "loading" | "off" | "on" | "blocked" | "install" | "unsupported";
const isIPhone = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

async function subscription(publicKey: string) {
  const reg = await navigator.serviceWorker.ready;
  return (await reg.pushManager.getSubscription()) ??
    reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
}

/** Turns notifications on for this phone. name tells apart what this phone asked for. */
export function PushSwitch({ name, publicKey, add, remove, children, onText, quiet }: {
  name: string; publicKey: string; children: ReactNode; onText?: string;
  add: (subscription: unknown) => Promise<{ error: string } | void>; remove: (endpoint: string) => Promise<void>;
  /** Shows nothing once notifications are on or cannot work here. */
  quiet?: boolean;
}) {
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const flag = `push:${name}`;

  useEffect(() => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window))
      return setState(isIPhone() && !matchMedia("(display-mode: standalone)").matches ? "install" : "unsupported");
    if (Notification.permission === "denied") return setState("blocked");
    let wanted = false;
    try { wanted = localStorage.getItem(flag) === "1"; } catch { /* private mode */ }
    if (!wanted || Notification.permission !== "granted") return setState("off");
    setState("on");
    // Browsers renew the address now and then, so save it again.
    subscription(publicKey).then((s) => add(s.toJSON())).catch(() => setState("off"));
    // Only once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function turnOn() {
    setBusy(true); setError("");
    try {
      // Phones only ask right after a tap, so this comes first.
      const answer = await Notification.requestPermission();
      if (answer !== "granted") return setState(answer === "denied" ? "blocked" : "off");
      const r = await add((await subscription(publicKey)).toJSON());
      if (r?.error) return setError(r.error);
      try { localStorage.setItem(flag, "1"); } catch { /* private mode: works until the page closes */ }
      setState("on");
    } catch { setError("Notifications did not turn on. Check your internet and try again."); }
    finally { setBusy(false); }
  }
  async function turnOff() {
    setBusy(true);
    try {
      const s = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (s) await remove(s.endpoint);
      localStorage.removeItem(flag);
      setState("off");
    } catch { setError("That did not work. Check your internet and try again."); }
    finally { setBusy(false); }
  }

  if (state === "loading" || (quiet && (state === "on" || state === "unsupported" || state === "blocked"))) return null;
  return (
    <div className="rounded-lg bg-tint p-4" aria-live="polite">
      {state === "on" ? (
        <div className="flex items-center justify-between gap-3">
          <p className="font-semibold text-good">✓ {onText ?? "Notifications are on for this phone."}</p>
          <button type="button" className="min-h-11 shrink-0 text-soft underline" disabled={busy} onClick={turnOff}>Turn off</button>
        </div>
      ) : (
        <>
          <p>{children}</p>
          {state === "off" && <button type="button" className="btn-line mt-3 w-full" disabled={busy} onClick={turnOn}>{busy ? "One moment…" : "Turn on notifications"}</button>}
          {state === "install" && <p className="mt-2 text-soft">On an iPhone, first add this app to your Home Screen: tap Share, then Add to Home Screen. Open it from there and turn notifications on.</p>}
          {state === "blocked" && <p className="mt-2 text-soft">Notifications are blocked for this site. Allow them in your browser&apos;s site settings, then open this page again.</p>}
          {state === "unsupported" && <p className="mt-2 text-soft">This browser can&apos;t show notifications. On Android, open the app in Chrome.</p>}
        </>
      )}
      {error && <p className="mt-2 font-medium text-alert">{error}</p>}
    </div>
  );
}

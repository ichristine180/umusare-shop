"use client";
import { createContext, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { isOutdated, reloadKeeping, restoreDraft } from "@/lib/outdated";

export type Result = { error?: string; ok?: string } | void;
const Pending = createContext(false);

/** A form that keeps what was typed when something goes wrong, and says what went wrong. */
export function ActionForm({ action, children, className, confirm: question, resetOnOk, onRestore }: {
  action: (data: FormData) => Promise<Result>; children: ReactNode; className?: string;
  confirm?: string; resetOnOk?: boolean;
  /** Receives what was typed before an app update reloaded the page, for fields kept in React state. */
  onRestore?: (fields: Record<string, string>) => void;
}) {
  const [pending, start] = useTransition();
  const [result, setResult] = useState<Result>();
  const [asking, setAsking] = useState(false);
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    const fields = restoreDraft(ref.current!);
    if (!fields) return;
    onRestore?.(fields);
    setResult({ ok: "The app was just updated. Check this page, then try again." });
    // Only once, when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function send() {
    const data = new FormData(ref.current!);
    setAsking(false);
    setResult(undefined);
    start(async () => {
      try {
        const r = await action(data);
        setResult(r);
        if (r?.ok && resetOnOk) ref.current?.reset();
      } catch (e) {
        // Next.js signals a redirect by throwing; let it through.
        if (typeof (e as { digest?: string })?.digest === "string" && (e as { digest: string }).digest.startsWith("NEXT_")) throw e;
        if (isOutdated(e)) {
          if (!reloadKeeping(ref.current!)) setResult({ error: "The app was updated. Close this page and open it again." });
          return;
        }
        setResult({ error: "No connection. Check your internet and try again." });
      }
    });
  }
  return (
    <Pending.Provider value={pending}>
      <form ref={ref} className={className} onSubmit={(e) => { e.preventDefault(); if (question) setAsking(true); else send(); }}>
        {children}
        {asking && (
          <div className="mt-3 rounded-md bg-alert-soft p-4">
            <p className="font-medium">{question}</p>
            <div className="mt-3 flex gap-2">
              <button type="button" className="btn btn-small bg-alert text-white" onClick={send}>Yes, continue</button>
              <button type="button" className="btn-line btn-small" onClick={() => setAsking(false)}>Go back</button>
            </div>
          </div>
        )}
        <div aria-live="polite">
          {result?.error && <p className="mt-3 rounded-md bg-alert-soft px-4 py-3 font-medium text-alert">{result.error}</p>}
          {result?.ok && <p className="mt-3 rounded-md bg-good-soft px-4 py-3 font-medium text-good">{result.ok}</p>}
        </div>
      </form>
    </Pending.Provider>
  );
}

export function Submit({ children, className = "btn-main w-full", busy = "One moment…", disabled }: {
  children: ReactNode; className?: string; busy?: string; disabled?: boolean;
}) {
  const pending = useContext(Pending);
  return <button className={className} disabled={pending || disabled}>{pending ? busy : children}</button>;
}

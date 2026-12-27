import { unstable_isUnrecognizedActionError } from "next/navigation";

/** True when the app was updated after this page was opened, and the page no longer fits it. */
export const isOutdated = unstable_isUnrecognizedActionError;

export type Draft = { form: number; at: number; fields: Record<string, string> };
const key = () => `draft:${location.pathname}`;
const position = (form: HTMLFormElement) => Array.from(document.forms).indexOf(form);

/** Reloads the page and keeps what was typed, never passwords. Returns false if a reload just failed to help. */
export function reloadKeeping(form: HTMLFormElement): boolean {
  try {
    const last = Number(sessionStorage.getItem("reloaded") ?? 0);
    if (Date.now() - last < 30_000) return false;
    const fields: Draft["fields"] = {};
    for (const [name, value] of new FormData(form))
      if (typeof value === "string" && !form.querySelector(`input[type=password][name="${CSS.escape(name)}"]`)) fields[name] = value;
    sessionStorage.setItem(key(), JSON.stringify({ form: position(form), at: Date.now(), fields } satisfies Draft));
    sessionStorage.setItem("reloaded", String(Date.now()));
  } catch { return false; } // Private browsing can refuse storage. Better to ask than to lose what was typed.
  location.reload();
  return true;
}

/** Puts a kept draft back into its form, once. */
export function restoreDraft(form: HTMLFormElement): Draft["fields"] | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(key()) ?? "null") as Draft | null;
    if (!d || d.form !== position(form)) return null;
    sessionStorage.removeItem(key());
    if (Date.now() - d.at > 60_000) return null;
    for (const el of Array.from(form.elements)) {
      if (el instanceof HTMLInputElement && (el.type === "radio" || el.type === "checkbox")) el.checked = d.fields[el.name] === el.value;
      else if ((el instanceof HTMLInputElement && el.type !== "hidden" && el.type !== "file") || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)
        if (el.name in d.fields) el.value = d.fields[el.name];
    }
    return d.fields;
  } catch { return null; }
}

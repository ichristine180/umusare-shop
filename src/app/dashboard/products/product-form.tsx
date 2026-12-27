"use client";
import { useRef, useState } from "react";
import { ActionForm, Submit } from "@/components/form";
import { thumbUrl, type Media } from "@/lib/media";
import { isOutdated, reloadKeeping } from "@/lib/outdated";
import type { Product } from "@/lib/products";
import { startUpload, storeProduct } from "../actions";

const SIZES = ["S", "M", "L", "XL", "XXL", "36", "38", "40", "42", "44"];
type Pic = { key: string; name: string; media?: Media; error?: string; progress: number };
const cell = (size: string, colour: string) => `${size}\n${colour}`;

export function ProductForm({ product }: { product?: Product }) {
  const [pics, setPics] = useState<Pic[]>(() => product?.media.map((m) => ({ key: m.id, name: "", media: m, progress: 1 })) ?? []);
  const [sizes, setSizes] = useState<string[]>(() => [...new Set(product?.variants.map((v) => v.size).filter(Boolean))]);
  const [colours, setColours] = useState<string[]>(() => [...new Set(product?.variants.map((v) => v.colour).filter(Boolean))]);
  const [qty, setQty] = useState<Record<string, string>>(() => Object.fromEntries(product?.variants.map((v) => [cell(v.size, v.colour), String(v.qty)]) ?? []));
  const [newSize, setNewSize] = useState("");
  const [newColour, setNewColour] = useState("");
  const media = useRef<HTMLInputElement>(null);
  const uploading = pics.some((p) => !p.media && !p.error);

  // An item without sizes or colours still has one row, for its quantity.
  const rows = (sizes.length ? sizes : [""]).flatMap((size) => (colours.length ? colours : [""]).map((colour) => ({ size, colour })));
  // Before a combination is given a quantity, an existing item counts as 0 and a new one as 1.
  const value = (r: { size: string; colour: string }) => qty[cell(r.size, r.colour)] ?? (product ? "0" : "1");
  const variants = rows.map((r) => ({
    ...r, qty: value(r) === "" ? -1 : Number(value(r)),
    was: product?.variants.find((v) => v.size === r.size && v.colour === r.colour)?.qty ?? 0,
  }));

  function addFiles(files: FileList | null) {
    for (const file of Array.from(files ?? []).slice(0, 8 - pics.length)) {
      const key = crypto.randomUUID();
      setPics((p) => [...p, { key, name: file.name, progress: 0 }]);
      const change = (c: Partial<Pic>) => setPics((p) => p.map((x) => (x.key === key ? { ...x, ...c } : x)));
      upload(file, (progress) => change({ progress })).then((media) => change({ media, progress: 1 }), (e: unknown) => {
        if (isOutdated(e) && reloadKeeping(media.current!.form!)) return;
        change({ error: e instanceof UploadError ? e.message : isOutdated(e) ? "The app was updated. Open this page again." : "Did not upload. Try again." });
      });
    }
  }
  const addTo = (list: string[], set: (v: string[]) => void, raw: string) => {
    const v = raw.trim();
    if (v && !list.some((x) => x.toLowerCase() === v.toLowerCase())) set([...list, v]);
  };

  function restore(fields: Record<string, string>) {
    const kept = JSON.parse(fields.media) as Media[], saved = JSON.parse(fields.variants) as typeof variants;
    setPics(kept.map((m) => ({ key: m.id, name: "", media: m, progress: 1 })));
    setSizes([...new Set(saved.map((v) => v.size).filter(Boolean))]);
    setColours([...new Set(saved.map((v) => v.colour).filter(Boolean))]);
    setQty(Object.fromEntries(saved.map((v) => [cell(v.size, v.colour), v.qty < 0 ? "" : String(v.qty)])));
  }

  return (
    <ActionForm action={storeProduct.bind(null, product?.id ?? null)} onRestore={restore} className="space-y-6">
      <input ref={media} type="hidden" name="media" value={JSON.stringify(pics.flatMap((p) => p.media ?? []))} />
      <input type="hidden" name="variants" value={JSON.stringify(variants)} />

      <div>
        <p className="label">Photos and video</p>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {pics.map((p, i) => (
            <div key={p.key} className="relative aspect-4/5 overflow-hidden rounded-md bg-tint">
              {p.media && <img src={thumbUrl(p.media)!} alt={`${p.media.kind === "video" ? "Video" : "Photo"} ${i + 1}`} className="size-full object-cover" />}
              {!p.media && <p className={`flex size-full items-center justify-center p-2 text-center text-sm ${p.error ? "text-alert" : "text-soft"}`}>
                {p.error ?? (p.progress < 1 ? `${Math.round(p.progress * 100)}%` : "Preparing…")}</p>}
              {p.media?.kind === "video" && <span className="absolute bottom-1.5 left-1.5 rounded bg-ink px-1.5 text-xs font-semibold text-white">Video</span>}
              <button type="button" aria-label={`Remove file ${i + 1}`} onClick={() => setPics((x) => x.filter((y) => y.key !== p.key))}
                className="absolute top-0 right-0 grid size-11 place-items-center"><span className="grid size-7 place-items-center rounded-full bg-white text-lg leading-none shadow">×</span></button>
            </div>
          ))}
          {pics.length < 8 && (
            <label className="flex aspect-4/5 flex-col items-center justify-center rounded-md border-2 border-dashed border-field p-2 text-center font-semibold text-rust hover:bg-tint focus-within:outline-3 focus-within:outline-[#2f7de1]">
              <span aria-hidden className="text-3xl leading-none font-light">+</span>Add photo or video
              <input type="file" accept="image/*,video/*" multiple className="sr-only" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
            </label>
          )}
        </div>
        <p className="hint">The first one is the cover. Videos are cut at 1 minute.</p>
      </div>

      <div><label className="label" htmlFor="name">Name</label><input id="name" name="name" defaultValue={product?.name} required maxLength={80} className="field" placeholder="Floral wrap dress" /></div>
      <div><label className="label" htmlFor="price">Price (RWF)</label><input id="price" name="price" inputMode="numeric" defaultValue={product?.price} required className="field" placeholder="18000" /></div>

      <fieldset>
        <legend className="label">Sizes</legend>
        <div className="flex flex-wrap gap-2">
          {[...SIZES, ...sizes.filter((s) => !SIZES.includes(s))].map((s) => {
            const on = sizes.includes(s);
            return <button key={s} type="button" aria-pressed={on} className={`chip ${on ? "border-ink bg-ink text-white" : ""}`}
              onClick={() => setSizes(on ? sizes.filter((x) => x !== s) : [...sizes, s])}>{s}</button>;
          })}
        </div>
        <AddOne label="Another size" value={newSize} set={setNewSize} max={20} add={() => { addTo(sizes, setSizes, newSize); setNewSize(""); }} />
      </fieldset>

      <fieldset>
        <legend className="label">Colours (optional)</legend>
        {colours.length > 0 && <div className="flex flex-wrap gap-2">
          {colours.map((c) => <button key={c} type="button" className="chip border-ink bg-ink text-white" aria-label={`Remove ${c}`} onClick={() => setColours(colours.filter((x) => x !== c))}>{c} ×</button>)}
        </div>}
        <AddOne label="Add a colour" value={newColour} set={setNewColour} max={30} add={() => { addTo(colours, setColours, newColour); setNewColour(""); }} />
      </fieldset>

      <fieldset>
        <legend className="label">How many do you have?</legend>
        <ul className="divide-y divide-line border-y border-line">
          {rows.map((r) => {
            const label = [r.size, r.colour].filter(Boolean).join(", ") || "Quantity";
            const v = value(r), k = cell(r.size, r.colour);
            const step = (by: number) => setQty({ ...qty, [k]: String(Math.max(0, (Number(v) || 0) + by)) });
            return (
              <li key={k} className="flex items-center justify-between gap-3 py-2">
                <span className="font-medium">{label}</span>
                <span className="flex items-center gap-1.5">
                  <button type="button" className="chip text-xl" aria-label={`One less ${label}`} onClick={() => step(-1)}>−</button>
                  <input inputMode="numeric" aria-label={`How many: ${label}`} value={v} onChange={(e) => setQty({ ...qty, [k]: e.target.value.replace(/\D/g, "").slice(0, 5) })} className="field w-16 text-center" />
                  <button type="button" className="chip text-xl" aria-label={`One more ${label}`} onClick={() => step(1)}>+</button>
                </span>
              </li>
            );
          })}
        </ul>
      </fieldset>

      <div><label className="label" htmlFor="description">Details (optional)</label><textarea id="description" name="description" defaultValue={product?.description} rows={3} maxLength={1000} className="field" placeholder="Fabric, fit, length" /></div>
      <Submit busy="Saving…" disabled={uploading}>{uploading ? "Uploading photos…" : product ? "Save changes" : "Add to shop"}</Submit>
    </ActionForm>
  );
}

function AddOne({ label, value, set, add, max }: { label: string; value: string; set: (v: string) => void; add: () => void; max: number }) {
  return (
    <div className="mt-2 flex gap-2">
      <input aria-label={label} placeholder={label} value={value} maxLength={max} className="field" onChange={(e) => set(e.target.value)}
        onBlur={add} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }} />
      <button type="button" className="btn-line" onClick={add}>Add</button>
    </div>
  );
}

/** A problem worth telling the owner about in its own words. */
class UploadError extends Error {}

/** Sends the file straight to Cloudinary, so big videos never pass through our server. */
async function upload(file: File, onProgress: (p: number) => void): Promise<Media> {
  const kind = file.type.startsWith("video/") ? "video" : "image";
  if (kind === "video" && file.size > 100 * 1024 * 1024) throw new UploadError("Too big. Use a shorter video.");
  const [body, permit] = await Promise.all([kind === "image" ? shrink(file) : file, startUpload(kind)]);
  if ("error" in permit) throw new UploadError(permit.error);
  const form = new FormData();
  for (const [k, v] of Object.entries(permit.fields)) form.append(k, String(v));
  form.append("file", body);
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open("POST", permit.url);
    x.responseType = "json";
    x.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
    x.onload = () => {
      if (x.status === 200 && x.response?.public_id) resolve({ kind, id: x.response.public_id });
      else { console.error("Cloudinary", x.status, x.response); reject(new UploadError("Did not upload. Try again.")); }
    };
    x.onerror = () => reject(new UploadError("No internet. Try again."));
    x.send(form);
  });
}

/** Makes photos smaller on the phone first, so they upload quickly on mobile data. */
async function shrink(file: File): Promise<Blob> {
  if (file.size < 400_000) return file;
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext("2d")!.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return await new Promise<Blob>((ok) => c.toBlob((b) => ok(b ?? file), "image/jpeg", 0.85));
  } catch {
    return file; // Cloudinary can still read formats this browser can't.
  }
}

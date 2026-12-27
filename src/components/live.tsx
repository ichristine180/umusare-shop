"use client";
import "leaflet/dist/leaflet.css";
import type { LayerGroup, Map as LMap } from "leaflet";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ago, distanceKm } from "@/lib/format";

type Point = { lat: number; lng: number };
type Live = { status: string; request: string | null; now: number; rider: (Point & { at: number }) | null };

/** Runs fn now and then every ms, but only while the page is on screen, to save mobile data. */
export function usePoll(fn: () => void, ms: number) {
  const latest = useRef(fn);
  useEffect(() => { latest.current = fn; });
  useEffect(() => {
    const go = () => { if (document.visibilityState === "visible") latest.current(); };
    go();
    const t = setInterval(go, ms);
    document.addEventListener("visibilitychange", go);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", go); };
  }, [ms]);
}

/** Reloads the dashboard when an order changes. Asking costs one small read, so it can ask often. */
export function AutoRefresh({ version, keep }: { version: number; keep: () => Promise<void> }) {
  const router = useRouter();
  const loadedAt = useRef(0);
  useEffect(() => { loadedAt.current = Date.now(); }, [version]);
  useEffect(() => { keep().catch(() => {}); }, [keep]);
  usePoll(async () => {
    try {
      const r = await fetch("/api/pulse");
      if (!r.ok) return;
      // Every 10 minutes it reloads anyway, so "2 hours ago" and "Late" stay right.
      if ((await r.json()).version !== version || Date.now() - loadedAt.current > 600_000) {
        loadedAt.current = Date.now();
        router.refresh();
      }
    } catch { /* offline: ask again next time */ }
  }, 15_000);
  return null;
}

/** Refreshes the page when the order's status changes, and shows the rider on a map during the trip. */
export function LiveOrder({ id, status, dest, request }: { id: string; status: string; dest: Point | null; request: string | null }) {
  const router = useRouter();
  const [live, setLive] = useState<Live | null>(null);
  usePoll(async () => {
    try {
      const r = await fetch(`/api/track/${id}`);
      if (!r.ok) return;
      const next: Live = await r.json();
      setLive(next);
      if (next.status !== status || (request && next.request !== request)) router.refresh();
    } catch { /* offline: the next poll tries again */ }
  }, status === "on_the_way" || request?.endsWith("true") ? 6000 : 20000);

  if (status !== "on_the_way") return null;
  const rider = live?.rider ?? null;
  const old = rider && live!.now - rider.at > 90_000;
  return (
    <section className="overflow-hidden rounded-lg border border-line">
      {rider && <MiniMap rider={rider} dest={dest} />}
      <div className="px-4 py-3" aria-live="polite">
        {!live ? <p>Looking for the rider…</p>
          : !rider ? <p>The rider has not shared a location yet. You can call them.</p>
          : <>
              <p className="font-semibold">
                {dest ? `Rider is about ${distance(distanceKm(rider, dest))} away in a straight line` : "Rider location"}
              </p>
              <p className="text-sm text-soft">
                {old ? `Last seen ${ago(rider.at, live.now)}. Their screen may be off.` : "Updated just now"}
              </p>
            </>}
      </div>
    </section>
  );
}
const distance = (km: number) => (km < 1 ? `${Math.max(50, Math.round(km * 20) * 50)} m` : `${km.toFixed(1)} km`);

function MiniMap({ rider, dest }: { rider: Point; dest: Point | null }) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ L: typeof import("leaflet"); map: LMap; marks: LayerGroup; framed: boolean } | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let gone = false;
    import("leaflet").then((mod) => {
      if (gone || !box.current) return;
      const L = mod.default ?? mod;
      const m = L.map(box.current, { zoomControl: false, scrollWheelZoom: false });
      L.tileLayer(process.env.NEXT_PUBLIC_TILE_URL || "https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(m);
      map.current = { L, map: m, marks: L.layerGroup().addTo(m), framed: false };
      setReady(true);
    });
    return () => { gone = true; map.current?.map.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    m.marks.clearLayers();
    const pin = (p: Point, colour: string, text: string) =>
      m.L.circleMarker([p.lat, p.lng], { radius: 10, color: "#fff", weight: 3, fillColor: colour, fillOpacity: 1 })
        .bindTooltip(text, { permanent: true, direction: "top", offset: [0, -10] }).addTo(m.marks);
    if (dest) pin(dest, "#b8430f", "Delivery");
    pin(rider, "#14202f", "Rider");
    // Frame both points once; afterwards leave the map where the person moved it.
    if (!m.framed) {
      if (dest) m.map.fitBounds([[rider.lat, rider.lng], [dest.lat, dest.lng]], { padding: [48, 48], maxZoom: 16 });
      else m.map.setView([rider.lat, rider.lng], 15);
      m.framed = true;
    } else if (!m.map.getBounds().contains([rider.lat, rider.lng])) m.map.panTo([rider.lat, rider.lng]);
  }, [ready, rider, dest]);

  return <div ref={box} className="relative z-0 h-72 w-full" role="img" aria-label="Map showing the rider" />;
}

import Link from "next/link";
import { Thumb } from "@/components/ui";
import { rwf } from "@/lib/format";
import type { Product } from "@/lib/products";

/** Clothes as customers see them, sold out last. from: the chosen items the customer came for, to go back to. */
export function ShopGrid({ shop, products, from }: { shop: string; products: Product[]; from?: string }) {
  const sorted = [...products].sort((a, b) => Number(b.stock > 0) - Number(a.stock > 0));
  return (
    <ul className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
      {sorted.map((p) => (
        <li key={p.id}>
          <Link href={`/s/${shop}/p/${p.id}${from ? `?from=${from}` : ""}`} className="block">
            <div className="relative">
              <Thumb of={p.media[0]} className={`aspect-4/5 w-full rounded-lg ${p.stock ? "" : "opacity-50"}`} />
              {p.stock === 0 && <span className="absolute bottom-2 left-2 rounded bg-ink px-2 py-1 text-sm font-semibold text-white">Sold out</span>}
              {p.stock === 1 && <span className="absolute bottom-2 left-2 rounded bg-white px-2 py-1 text-sm font-semibold">Last one</span>}
            </div>
            <p className="mt-2 leading-snug font-medium">{p.name}</p>
            <p className="font-bold">{rwf(p.price)}</p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

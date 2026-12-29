import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LinkPreview } from "@/components/link-preview";
import { Back } from "@/components/ui";
import { getShop } from "@/lib/firebase";
import { rwf } from "@/lib/format";
import { fullUrl, previewUrl, thumbUrl } from "@/lib/media";
import { isPicks } from "@/lib/picks";
import { getProduct } from "@/lib/products";
import { ChooseForm } from "./choose-form";

type Props = { params: Promise<{ slug: string; id: string }>; searchParams: Promise<{ from?: string | string[] }> };
async function load({ params }: Pick<Props, "params">) {
  const { slug, id } = await params;
  const shop = await getShop(slug);
  const p = shop && (await getProduct(shop.id, id));
  return p && !p.hidden ? { shop, p } : null;
}

const titleOf = (p: { name: string; price: number }) => `${p.name}, ${rwf(p.price)}`;
export async function generateMetadata(props: Props): Promise<Metadata> {
  const r = await load(props);
  return r ? { title: titleOf(r.p) } : {};
}

export default async function ProductPage(props: Props) {
  const r = await load(props);
  if (!r) notFound();
  const { shop, p } = r;
  const { from } = await props.searchParams;
  return (
    <>
      <LinkPreview title={titleOf(p)} description={`Order from ${shop.name}`} image={previewUrl(p.media[0])} />
      {typeof from === "string" && isPicks(from)
        ? <Back href={`/s/${shop.id}/items/${from}`}>Chosen clothes</Back> : <Back href={`/s/${shop.id}`}>All clothes</Back>}
      <div className="grid gap-6 md:grid-cols-2 md:gap-10">
        <div className="-mx-4 flex snap-x snap-mandatory gap-2 overflow-x-auto px-4 md:mx-0 md:px-0" tabIndex={0} aria-label="Photos and video">
          {p.media.map((m, i) => (
            <div key={m.id} className={`aspect-4/5 shrink-0 snap-center overflow-hidden rounded-lg bg-tint ${p.media.length > 1 ? "w-[88%]" : "w-full"}`}>
              {m.kind === "video"
                ? <video src={fullUrl(m)} poster={thumbUrl(m)!} controls playsInline preload="none" className="size-full object-contain" />
                : <img src={fullUrl(m)} alt={`${p.name}, photo ${i + 1}`} loading={i ? "lazy" : "eager"} className="size-full object-cover" />}
            </div>
          ))}
        </div>
        <div>
          <h1>{p.name}</h1>
          <p className="mt-1 text-2xl font-bold">{rwf(p.price)}</p>
          {p.description && <p className="mt-3 max-w-prose whitespace-pre-line">{p.description}</p>}
          <ChooseForm shop={shop.id} product={{ id: p.id, name: p.name, price: p.price, picture: p.media[0] ?? null }} variants={p.variants} />
          <p className="mt-4 text-soft">Delivery {rwf(shop.delivery_fee)}. You get a link to follow your order.</p>
        </div>
      </div>
    </>
  );
}

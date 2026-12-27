import { notFound } from "next/navigation";
import { ShareButton, SharePhoto } from "@/components/client-bits";
import { ActionForm, Submit } from "@/components/form";
import { Back } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { rwf } from "@/lib/format";
import { shareUrl } from "@/lib/media";
import { getProduct } from "@/lib/products";
import { deleteProduct, setHidden } from "../../actions";
import { ProductForm } from "../product-form";

export default async function EditProduct({ params }: { params: Promise<{ id: string }> }) {
  const { shop } = await requireOwner();
  const p = await getProduct(shop.id, (await params).id);
  if (!p) notFound();
  const share = { url: `${process.env.APP_URL || "http://localhost:3000"}/s/${shop.id}/p/${p.id}`, text: `${p.name}, ${rwf(p.price)}. Order here:` };
  return (
    <>
      <Back href="/dashboard/products">Clothes</Back>
      <h1 className="mb-4">{p.name}</h1>
      {!p.hidden && <div className="mb-6">{p.media[0] ? <SharePhoto photo={shareUrl(p.media[0])} name={p.name} {...share} /> : <ShareButton {...share} />}</div>}
      <ProductForm product={p} />
      <div className="mt-8 grid grid-cols-2 gap-2 border-t border-line pt-6">
        <ActionForm action={setHidden.bind(null, p.id, !p.hidden)}><Submit className="btn-line w-full">{p.hidden ? "Show in shop" : "Hide from shop"}</Submit></ActionForm>
        <ActionForm action={deleteProduct.bind(null, p.id)} confirm="Delete this item? Past orders keep their details."><Submit className="btn-danger w-full">Delete</Submit></ActionForm>
      </div>
    </>
  );
}

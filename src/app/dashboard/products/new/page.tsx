import { Back } from "@/components/ui";
import { requireOwner } from "@/lib/auth";
import { ProductForm } from "../product-form";

export default async function NewProduct() {
  await requireOwner();
  return <><Back href="/dashboard/products">Clothes</Back><h1 className="mb-4">Add an item</h1><ProductForm /></>;
}

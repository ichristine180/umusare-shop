import { getShop } from "@/lib/firebase";

export async function GET(_r: Request, { params }: { params: Promise<{ slug: string }> }) {
  const shop = await getShop((await params).slug);
  if (!shop) return new Response("Not found", { status: 404 });
  return Response.json({
    id: `/s/${shop.id}`, name: shop.name, short_name: shop.name.slice(0, 12), start_url: `/s/${shop.id}`, scope: "/",
    display: "standalone", background_color: "#ffffff", theme_color: "#14202f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json" } });
}

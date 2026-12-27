export const dynamic = "force-static";

export function GET() {
  return Response.json({
    id: "/dashboard", name: "Umusare shop manager", short_name: "Umusare", start_url: "/dashboard", scope: "/",
    display: "standalone", background_color: "#ffffff", theme_color: "#14202f",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  }, { headers: { "Content-Type": "application/manifest+json" } });
}

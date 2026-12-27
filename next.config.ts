import { createHash } from "node:crypto";
import type { NextConfig } from "next";

// Next.js names every form action using this key, and picks a new random key for each build. Without a
// fixed one, a page that is open during an update can no longer save anything. It is not a secret here:
// it would only protect actions written inside a page, and all of ours are in "use server" files.
process.env.NEXT_SERVER_ACTIONS_ENCRYPTION_KEY ??= createHash("sha256").update("umusare-shop").digest("base64");

const config: NextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Order and rider links contain a secret, so other sites only ever see our domain.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Permissions-Policy", value: "geolocation=(self), camera=(self), microphone=()" },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
};
export default config;

import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
const isLocalSupabase = ["127.0.0.1", "localhost"].includes(supabaseUrl.hostname);

// This computer's addresses on the local network.
const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .flatMap((address) => (address && !address.internal && address.family === "IPv4" ? [address.address] : []));

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Lets the development server be used as 127.0.0.1, and from a phone on the
  // same Wi-Fi by this computer's address or name. Without this the pages show
  // but no button works.
  allowedDevOrigins: ["127.0.0.1", "*.local", ...lanAddresses],
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [
      new URL(`${supabaseUrl.origin}/storage/v1/object/public/menu-photos/**`),
    ],
    // Only for local development, where Supabase runs on this computer.
    dangerouslyAllowLocalIP: isLocalSupabase,
  },
  experimental: {
    // Dish photos are sent through a server action: 3 MB plus form overhead.
    serverActions: { bodySizeLimit: "4mb" },
  },
};

export default nextConfig;

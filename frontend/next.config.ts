import type { NextConfig } from "next";

const supabaseUrl = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "http://127.0.0.1:54321");
const isLocalSupabase = ["127.0.0.1", "localhost"].includes(supabaseUrl.hostname);

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Lets the development server be opened as 127.0.0.1 as well as localhost.
  allowedDevOrigins: ["127.0.0.1"],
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

import type { NextConfig } from "next";

/**
 * Talk's admin dashboard. A separate app from the main site (its own process, port, sign-in and address), so it can
 * be locked down on its own: see README.md.
 */
const nextConfig: NextConfig = {
  cacheComponents: true,
  // A self-contained server (.next/standalone) for the container image (Dockerfile).
  output: "standalone",
  poweredByHeader: false,
  // This folder is its own project: don't let Next pick the main site's lockfile as the root.
  turbopack: {
    root: __dirname,
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;

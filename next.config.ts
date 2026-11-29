import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Static preview folders in /public: let their short addresses open the folder's index page.
  async redirects() {
    return ["/concepts", "/mockups/path", "/mockups/path-v2", "/mockups/chapter", "/mockups/today-actions", "/mockups/round4", "/mockups/accent-flow", "/gallery", "/mockups"].map((source) => ({
      source,
      destination: `${source}/index.html`,
      permanent: false,
    }));
  },
  // Lets test builds use their own folder (NEXT_DIST_DIR=.next-test) without touching the live build in .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The speech SDK is a CommonJS library that uses websockets; load it from node_modules instead of bundling it.
  serverExternalPackages: ["microsoft-cognitiveservices-speech-sdk", "sherpa-onnx-node"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

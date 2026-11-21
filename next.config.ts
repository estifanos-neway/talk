import type { NextConfig } from "next";

const nextConfig: NextConfig = {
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

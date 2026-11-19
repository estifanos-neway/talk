import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The speech SDK is a CommonJS library that uses websockets; load it from node_modules instead of bundling it.
  serverExternalPackages: ["microsoft-cognitiveservices-speech-sdk"],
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

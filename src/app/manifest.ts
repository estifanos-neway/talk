import type { MetadataRoute } from "next";

/** Lets Talk be added to a phone's home screen with its own icon, opening like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Talk",
    short_name: "Talk",
    description: "A little clearer, in your own voice.",
    start_url: "/",
    display: "standalone",
    background_color: "#FBFAF6",
    theme_color: "#FBFAF6",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

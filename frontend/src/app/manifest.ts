import type { MetadataRoute } from "next";
import { ENV } from "@/config/env";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: ENV.appTitle,
    short_name: ENV.appTitle,
    description: ENV.appDescription,
    id: "/",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "any",
    lang: ENV.locale,
    dir: "ltr",
    background_color: "#f8f9fa",
    theme_color: "#2563eb",
    categories: ["productivity", "utilities"],
    icons: [
      {
        src: "/icons/icon-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
      {
        src: "/icons/icon-maskable-512x512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}

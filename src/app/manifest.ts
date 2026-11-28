import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MomHaven",
    short_name: "MomHaven",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#4B1D8C",
    icons: [
      {
        src: "/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}

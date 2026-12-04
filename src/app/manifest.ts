import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "GaadiClear",
    short_name: "GaadiClear",
    description:
      "Check Indian used-car papers, bank loans, traffic fines, and WhatsApp voice notes before safely paying the seller.",
    start_url: "/",
    display: "standalone",
    background_color: "#EAE7DF",
    theme_color: "#001A33",
    icons: [
      {
        src: "/brand/gaadiclear-icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/brand/gaadiclear-icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/brand/gaadiclear-icon-180.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  };
}

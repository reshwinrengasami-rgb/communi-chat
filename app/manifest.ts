import type { MetadataRoute } from "next";

/** Lets phones add CommuniChat to the home screen and open it like an app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CommuniChat",
    short_name: "CommuniChat",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#0d0e14",
    theme_color: "#0d0e14",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}

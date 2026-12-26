import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "我的小屋",
    short_name: "我的小屋",
    start_url: "/",
    display: "standalone",
    background_color: "#E6E1D8",
    theme_color: "#E6E1D8",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}

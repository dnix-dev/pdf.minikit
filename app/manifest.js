export const dynamic = "force-static";

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export default function manifest() {
  return {
    name: "PDF minikit",
    short_name: "minikit",
    description: "Combine and split PDFs in your browser. Files never leave your device.",
    start_url: `${base}/pdf`,
    scope: `${base}/pdf`,
    display: "standalone",
    background_color: "#e8e6ee",
    theme_color: "#211e2b",
    icons: [192, 512].map((size) => ({
      src: `${base}/icons/icon-${size}.png`,
      sizes: `${size}x${size}`,
      type: "image/png",
      purpose: "any",
    })),
  };
}

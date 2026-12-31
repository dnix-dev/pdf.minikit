export const dynamic = "force-static";

const base = process.env.NEXT_PUBLIC_BASE_PATH || "";

export default function manifest() {
  return {
    name: "PDF minikit",
    short_name: "PDF minikit",
    description: "Privacy-first PDF merger and splitter for sensitive and confidential files. Nothing is uploaded.",
    start_url: `${base}/`,
    scope: `${base}/`,
    display: "standalone",
    background_color: "#e8e6ee",
    theme_color: "#211e2b",
    icons: [
      ...[192, 512].map((size) => ({
        src: `${base}/icons/icon-${size}.png`,
        sizes: `${size}x${size}`,
        type: "image/png",
        purpose: "any",
      })),
      // For Android, which cuts an installed app's icon to its own shape: the same mark with more room around it.
      { src: `${base}/icons/icon-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

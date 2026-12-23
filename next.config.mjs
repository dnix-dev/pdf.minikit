// Set NEXT_PUBLIC_BASE_PATH (e.g. "/pdf-minikit") when hosting under a subfolder.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** @type {import('next').NextConfig} */
export default {
  output: "export",
  basePath,
  // Lets a phone on the same Wi-Fi use `next dev` through the computer's address
  // (for example http://192.168.1.20:3000). It only affects the dev server.
  allowedDevOrigins: ["192.168.*.*", "10.*.*.*", "*.local"],
};

// Set NEXT_PUBLIC_BASE_PATH (e.g. "/pdf-minikit") when hosting under a subfolder.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH || "";

/** @type {import('next').NextConfig} */
export default {
  output: "export",
  basePath,
};

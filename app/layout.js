import localFont from "next/font/local";
import { CSP } from "@/lib/csp";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

// Bundled with the app, so nothing is requested from another site.
const plex = localFont({
  variable: "--font-plex",
  display: "swap",
  src: [
    { path: "./fonts/ibm-plex-sans-latin-400-normal.woff2", weight: "400", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-500-normal.woff2", weight: "500", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/ibm-plex-sans-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
});
const bricolage = localFont({
  variable: "--font-bricolage",
  display: "swap",
  src: [
    { path: "./fonts/bricolage-grotesque-latin-600-normal.woff2", weight: "600", style: "normal" },
    { path: "./fonts/bricolage-grotesque-latin-700-normal.woff2", weight: "700", style: "normal" },
  ],
});

export const metadata = {
  title: "PDF minikit",
  description: "Combine PDFs and images in your browser. Files never leave your device.",
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#e8e6ee" },
    { media: "(prefers-color-scheme: dark)", color: "#15141a" },
  ],
};

export default function RootLayout({ children }) {
  return (
    // The theme script sets a class on <html> before React loads.
    <html lang="en" suppressHydrationWarning className={`${plex.variable} ${bricolage.variable}`}>
      <head>
        {/* Development needs eval and a websocket, so the policy is for builds only. */}
        {process.env.NODE_ENV === "production" && (
          <meta httpEquiv="Content-Security-Policy" content={CSP} />
        )}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-page font-sans text-ink antialiased">
        {children}
      </body>
    </html>
  );
}

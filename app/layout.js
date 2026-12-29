import localFont from "next/font/local";
import { CSP } from "@/lib/csp";
import { THEME_SCRIPT } from "@/lib/theme";
import { SCHEME_SCRIPT } from "@/lib/scheme";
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

// The address the site is served from. Set NEXT_PUBLIC_SITE_URL if it moves to another domain.
const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://pdf.ndcls.dev";
const NAME = "PDF minikit";
const TITLE = `${NAME}: private PDF merger and splitter in your browser`;
// Kept under about 160 characters, which is what search results show.
const DESCRIPTION =
  "Privacy-first PDF merger and splitter for sensitive and confidential files. Runs in your browser: nothing is uploaded, no account, no analytics.";

export const metadata = {
  metadataBase: new URL(SITE),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: NAME,
  category: "productivity",
  keywords: ["private PDF tool", "merge PDF", "split PDF", "combine PDF without upload", "offline PDF editor", "images to PDF"],
  robots: { index: true, follow: true },
  // The app is the home page, so this is the address search engines and shared links should use.
  alternates: { canonical: "/" },
  openGraph: {
    type: "website",
    url: "/",
    siteName: NAME,
    locale: "en_US",
    title: TITLE,
    description: DESCRIPTION,
  },
  // The card image comes from twitter-image.png, next to this file.
  twitter: { card: "summary_large_image", title: TITLE, description: DESCRIPTION },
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
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT + ";" + SCHEME_SCRIPT }} />
      </head>
      <body className="min-h-dvh bg-page font-sans text-ink antialiased">
        {children}
      </body>
    </html>
  );
}

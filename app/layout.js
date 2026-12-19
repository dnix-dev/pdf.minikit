import { CSP } from "@/lib/csp";
import { THEME_SCRIPT } from "@/lib/theme";
import "./globals.css";

export const metadata = {
  title: "PDF minikit",
  description: "Combine PDFs and images in your browser. Files never leave your device.",
};

export const viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafaf9" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0a09" },
  ],
};

export default function RootLayout({ children }) {
  return (
    // The theme script sets a class on <html> before React loads.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Development needs eval and a websocket, so the policy is for builds only. */}
        {process.env.NODE_ENV === "production" && (
          <meta httpEquiv="Content-Security-Policy" content={CSP} />
        )}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-screen bg-stone-50 text-stone-900 antialiased dark:bg-stone-950 dark:text-stone-100">
        {children}
      </body>
    </html>
  );
}

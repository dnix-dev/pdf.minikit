// What search engines and shared links are told about the site.

// The address the site is served from. Set NEXT_PUBLIC_SITE_URL if it moves to another domain.
export const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://pdf.ndcls.dev";
export const NAME = "PDF minikit";
export const TITLE = `${NAME}: private PDF merger and splitter in your browser`;
// Kept under about 160 characters, which is what search results show.
export const DESCRIPTION =
  "Privacy-first PDF merger and splitter for sensitive and confidential files. Runs in your browser: nothing is uploaded, no account, no analytics.";

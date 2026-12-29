import { SITE } from "@/lib/site";

export const dynamic = "force-static";

// The app is one page.
export default function sitemap() {
  return [{ url: new URL("/", SITE).href }];
}

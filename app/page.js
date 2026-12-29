import Workspace from "@/components/Workspace";
import { DESCRIPTION, NAME, SITE } from "@/lib/site";

// Tells search engines what this is: a web app that costs nothing to use.
const APP = {
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: NAME,
  url: new URL("/", SITE).href,
  description: DESCRIPTION,
  applicationCategory: "UtilitiesApplication",
  operatingSystem: "Any",
  browserRequirements: "Requires JavaScript",
  isAccessibleForFree: true,
  offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  featureList: [
    "Merge PDFs, images and documents into one PDF",
    "Split a PDF by exporting chosen pages",
    "Reorder, rotate and delete pages",
    "Add page numbers and watermarks",
    "Works offline, with no uploads",
  ],
};

export default function Page() {
  return (
    <>
      {/* Data, not a script that runs. "<" is escaped so that no text in it can end the element. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(APP).replace(/</g, "\\u003c") }} />
      <Workspace />
    </>
  );
}

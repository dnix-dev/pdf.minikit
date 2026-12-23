import { redirect } from "next/navigation";

// The app lives at /pdf. On the live site vercel.json sends visitors there; this covers
// `next dev` and any other host, where the static export has no redirects of its own.
export default function Home() {
  redirect("/pdf");
}

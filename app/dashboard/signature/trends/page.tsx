import { redirect } from "next/navigation";

/** Trends and form show the same thing, so there is one page for both. */
export default function SignatureTrendsPage() {
  redirect("/dashboard/practice/form");
}

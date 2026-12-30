import { redirect } from "next/navigation";

/** Records now sit on the Signature overview. Old links still work. */
export default function SignatureRecordsPage() {
  redirect("/dashboard/signature#records");
}

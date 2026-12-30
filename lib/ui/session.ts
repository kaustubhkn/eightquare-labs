import { connection } from "next/server";
import { auth as readSession } from "@/lib/auth";

/** The session, for pages. Waiting for the request first keeps the session refresh out of prerendering. */
export async function auth() {
  await connection();
  return readSession();
}

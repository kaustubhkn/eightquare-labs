import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import DemoSignIn from "@/components/board/DemoSignIn";
import EntryScreen from "@/components/board/EntryScreen";
import SignInOptions from "@/components/board/SignInOptions";
import { googleAuthEnabled } from "@/lib/auth.config";
import { emailLoginAvailable } from "@/lib/email/magicLink";
import { isDemoMode } from "@/lib/demo/mode";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return <EntryScreen><Suspense fallback={<div className="mt-8 h-11" />}><Options /></Suspense></EntryScreen>;
}

async function Options() {
  // Read when the page is requested, so one build can run with or without the demo.
  await connection();
  return isDemoMode ? <DemoSignIn /> : <SignInOptions google={googleAuthEnabled} email={emailLoginAvailable} />;
}

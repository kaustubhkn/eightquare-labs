import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import DemoSignIn from "@/components/board/DemoSignIn";
import EntryScreen from "@/components/board/EntryScreen";
import LichessSignIn from "@/components/board/LichessSignIn";
import { isDemoMode } from "@/lib/demo/mode";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return <EntryScreen><Suspense fallback={<div className="mt-8 h-11" />}><SignInOptions /></Suspense></EntryScreen>;
}

async function SignInOptions() {
  // Read when the page is requested, so one build can run with or without the demo.
  await connection();
  return isDemoMode ? <DemoSignIn /> : <LichessSignIn />;
}

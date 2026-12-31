import type { Metadata } from "next";
import Link from "next/link";
import PgnAnalyzer from "@/components/board/PgnAnalyzer";
import ThemeToggle from "@/components/ui/ThemeToggle";
import Wordmark from "@/components/ui/Wordmark";

export const metadata: Metadata = { title: "Review one game" };

export default function PgnPage() {
  return <div className="mx-auto min-h-dvh w-full max-w-[77.5rem] px-4 pb-16 sm:px-6 lg:px-10">
    <header className="-mr-3 flex items-center justify-between pb-8 pt-3 lg:pt-6"><Link href="/" aria-label="EightSquare"><Wordmark /></Link><ThemeToggle /></header>
    <main><PgnAnalyzer /></main>
  </div>;
}

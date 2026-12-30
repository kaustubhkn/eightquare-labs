import { connection, NextRequest, NextResponse } from "next/server";
import { isDemoMode } from "@/lib/demo/mode";
import { emptyOpponentFeatures } from "@/lib/lichess/opponentFeatures";

/** Answers /api/opponent in the demo. A real account may share a sample name, so none is looked up. */
export async function GET(request: NextRequest) {
  await connection();
  if (!isDemoMode) return NextResponse.json({ error: "not found" }, { status: 404 });
  return NextResponse.json(emptyOpponentFeatures(request.nextUrl.searchParams.get("username") ?? ""));
}

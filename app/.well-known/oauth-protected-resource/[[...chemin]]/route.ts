import { NextResponse } from "next/server";
import { ressourceProtegee } from "@/lib/mcp/metadonnees";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return NextResponse.json(ressourceProtegee(req), { headers: { "Access-Control-Allow-Origin": "*" } });
}

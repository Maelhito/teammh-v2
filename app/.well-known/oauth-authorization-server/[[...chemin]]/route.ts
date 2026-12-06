import { NextResponse } from "next/server";
import { serveurAutorisation } from "@/lib/mcp/metadonnees";

export const dynamic = "force-dynamic";

export function GET(req: Request) {
  return NextResponse.json(serveurAutorisation(req), { headers: { "Access-Control-Allow-Origin": "*" } });
}

import { randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { retourAutorise } from "@/lib/mcp/jetons";

export const dynamic = "force-dynamic";

/**
 * Enregistrement dynamique du client OAuth (RFC 7591) : Claude se présente avant
 * la première connexion. Rien n'est stocké — l'identifiant rendu ne donne aucun
 * droit, et seules les adresses de retour de Claude sont acceptées.
 */
export async function POST(req: NextRequest) {
  const corps = await req.json().catch(() => ({}));
  const retours: unknown[] = Array.isArray(corps.redirect_uris) ? corps.redirect_uris : [];
  if (!retours.length || !retours.every((u) => typeof u === "string" && retourAutorise(u))) {
    return NextResponse.json(
      { error: "invalid_redirect_uri", error_description: "Seul Claude peut se connecter à TeamMJ." },
      { status: 400 },
    );
  }
  return NextResponse.json(
    {
      client_id: `claude-${randomBytes(12).toString("hex")}`,
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: typeof corps.client_name === "string" ? corps.client_name : "Claude",
      redirect_uris: retours,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    { status: 201 },
  );
}

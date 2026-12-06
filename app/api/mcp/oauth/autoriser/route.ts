import { NextRequest, NextResponse } from "next/server";
import { DUREE_DEMANDE_S, retourAutorise, signer } from "@/lib/mcp/jetons";

export const dynamic = "force-dynamic";

/**
 * Début de la connexion : Claude ouvre cette adresse dans le navigateur.
 * On vérifie la demande puis on l'emballe (signée) pour la page de consentement
 * /connecteur-claude, où la personne se connecte avec son compte TeamMJ.
 */
export function GET(req: NextRequest) {
  const p = req.nextUrl.searchParams;
  const redirectUri = p.get("redirect_uri") ?? "";
  const clientId = p.get("client_id") ?? "";
  const challenge = p.get("code_challenge") ?? "";

  // Adresse de retour inconnue : on n'y renvoie RIEN, pas même une erreur
  if (!retourAutorise(redirectUri)) {
    return new NextResponse("Adresse de retour non autorisée.", { status: 400 });
  }

  const erreur = (code: string, description: string) => {
    const u = new URL(redirectUri);
    u.searchParams.set("error", code);
    u.searchParams.set("error_description", description);
    const state = p.get("state");
    if (state) u.searchParams.set("state", state);
    return NextResponse.redirect(u);
  };

  if (p.get("response_type") !== "code") return erreur("unsupported_response_type", "Seul response_type=code est accepté.");
  if (!clientId) return erreur("invalid_request", "client_id manquant.");
  if (!challenge || p.get("code_challenge_method") !== "S256") {
    return erreur("invalid_request", "PKCE S256 obligatoire.");
  }

  const demande = signer(
    "demande",
    { redirectUri, clientId, challenge, state: p.get("state") ?? null },
    DUREE_DEMANDE_S,
  );
  const page = new URL("/connecteur-claude", req.nextUrl.origin);
  page.searchParams.set("demande", demande);
  return NextResponse.redirect(page);
}

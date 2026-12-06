import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { membreAutorise } from "@/lib/mcp/acces";
import { DUREE_CODE_S, signer, verifier } from "@/lib/mcp/jetons";

export const dynamic = "force-dynamic";

type Demande = { redirectUri: string; clientId: string; challenge: string; state: string | null };

/**
 * Clic sur « Autoriser » dans /connecteur-claude. La personne doit être connectée
 * à TeamMJ (cookie de session) et être admin ou coach. Renvoie l'adresse de
 * retour vers Claude, avec le code d'autorisation.
 */
export async function POST(req: NextRequest) {
  const { demande: brute } = await req.json().catch(() => ({}));
  const demande = verifier<Demande>("demande", brute);
  if (!demande) {
    return NextResponse.json({ error: "Demande expirée. Relance la connexion depuis Claude." }, { status: 400 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Connecte-toi d'abord." }, { status: 401 });

  const membre = await membreAutorise(user.id);
  if (!membre) {
    return NextResponse.json({ error: "Ce compte n'est ni admin ni coach : accès refusé." }, { status: 403 });
  }

  const code = signer(
    "code",
    { uid: user.id, clientId: demande.clientId, redirectUri: demande.redirectUri, challenge: demande.challenge },
    DUREE_CODE_S,
  );
  const retour = new URL(demande.redirectUri);
  retour.searchParams.set("code", code);
  if (demande.state) retour.searchParams.set("state", demande.state);
  return NextResponse.json({ redirection: retour.toString() });
}

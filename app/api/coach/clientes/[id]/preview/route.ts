import { NextRequest, NextResponse } from "next/server";
import { checkCoachAccess } from "@/lib/check-coach-access";
import { coachPeutVoirCliente } from "@/lib/check-cliente-assignee";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * « Voir comme cliente » : pose le cookie d'aperçu et emmène directement le
 * coach sur l'écran d'accueil de la cliente, tel qu'elle le voit à cet instant.
 *
 * C'est un GET, donc un simple lien : le coach clique, le navigateur navigue.
 * L'ancienne version faisait un POST puis un `window.open()` — déclenché après
 * deux requêtes, il n'était plus rattaché au clic et les navigateurs le
 * bloquaient comme une pop-up. D'où le « je clique et rien ne s'ouvre ».
 *
 * La destination est décidée ici, côté serveur, car elle dépend de l'offre de
 * la cliente : l'app TTL (/ttl) n'est pas l'app TTM (/dashboard).
 */
/**
 * Une erreur ici doit se VOIR : un `NextResponse.json({...}, {status: 403})`
 * s'affiche comme une page quasi blanche (juste `{"error":"..."}` en tout
 * petit) — pile ce qu'un coach décrit comme « ça charge et ça renvoie sur
 * rien ». On renvoie donc toujours une page HTML lisible, avec un lien pour
 * revenir.
 */
function pageErreur(message: string, status: number) {
  return new NextResponse(
    `<!doctype html><html lang="fr"><meta charset="utf-8">` +
      `<body style="font-family:system-ui;padding:32px;color:#1a1a1a">` +
      `<p style="font-size:15px;font-weight:700">${message}</p>` +
      `<a href="/coach/clientes" style="color:#7C3AED">← Retour à la liste des clientes</a>` +
      `</body></html>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const coach = await checkCoachAccess();
  if (!coach) return pageErreur("Session expirée — reconnecte-toi puis réessaie.", 403);

  const { id } = await params;
  if (!(await coachPeutVoirCliente(coach, id))) {
    return pageErreur("Cette cliente ne t'est pas attribuée.", 403);
  }

  const admin = createSupabaseAdminClient();
  const { data: offreRow } = await admin
    .from("offres_clientes")
    .select("offre")
    .eq("user_id", id)
    .maybeSingle();

  const cible = offreRow?.offre === "TTL" ? "/ttl" : "/dashboard";

  const response = NextResponse.redirect(new URL(cible, request.url));
  response.cookies.set("preview_user_id", id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 4, // 4h
  });

  return response;
}

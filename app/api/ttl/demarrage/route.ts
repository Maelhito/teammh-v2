import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { isMissingTableError } from "@/lib/questionnaire-missing-table";
import { validerDepart } from "@/lib/ttl-demarrage";

export const dynamic = "force-dynamic";

/**
 * Enregistre le questionnaire de départ de la cliente connectée (pop-up de l'accueil).
 * completed_at rempli = le pop-up ne s'affiche plus et le reste de l'app s'ouvre.
 * Le calcul de calories, lui, reste à faire dans son module.
 */
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const v = validerDepart(body?.reponses);
  if ("erreur" in v) return NextResponse.json({ error: v.erreur }, { status: 400 });

  const maintenant = new Date().toISOString();
  const { error } = await createSupabaseAdminClient().from("ttl_questionnaire").upsert(
    { user_id: user.id, reponses: v.reponses, completed_at: maintenant, updated_at: maintenant },
    { onConflict: "user_id" }
  );
  if (error) {
    const message = isMissingTableError(error)
      ? "Le questionnaire n'est pas encore activé, réessaie un peu plus tard."
      : "Erreur : tes réponses n'ont pas été enregistrées, réessaie.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
}

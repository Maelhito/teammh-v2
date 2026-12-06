import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { isMissingTableError } from "@/lib/questionnaire-missing-table";
import { calculerCalories, lireFrequence, verifierReponses, type ReponsesCalcul } from "@/lib/calories";
import { getPlansAlimentaires, TTL_PLAN_CALORIES } from "@/lib/ttl";

export const dynamic = "force-dynamic";

/**
 * Enregistre le calcul d'apport journalier de la cliente connectée (module 3).
 * Le serveur refait le calcul lui-même : on n'enregistre jamais un résultat
 * envoyé par le navigateur.
 */
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const brut = (body?.reponses ?? {}) as Record<string, unknown>;
  const nombre = (v: unknown) => (typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v.replace(",", ".")) : NaN);
  const candidat = {
    age: nombre(brut.age),
    taille: nombre(brut.taille),
    poids: nombre(brut.poids),
    journee: brut.journee,
    frequence: lireFrequence(brut.frequence),
    intensite: lireFrequence(brut.frequence) === 0 ? null : brut.intensite,
    objectif: brut.objectif,
  };
  const probleme = verifierReponses(candidat);
  if (probleme) return NextResponse.json({ error: probleme }, { status: 400 });
  const reponses = candidat as ReponsesCalcul;

  // Le plan conseillé est choisi parmi ceux réellement en ligne.
  const enLigne = [...new Set((await getPlansAlimentaires()).map((p) => p.calories))];
  const resultat = calculerCalories(reponses, enLigne.length ? enLigne : TTL_PLAN_CALORIES);

  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("ttl_calories").upsert(
    { user_id: user.id, reponses, resultat, updated_at: new Date().toISOString() },
    { onConflict: "user_id" }
  );
  if (error) {
    const message = isMissingTableError(error)
      ? "Le calculateur n'est pas encore activé, réessaie un peu plus tard."
      : "Erreur : ton calcul n'a pas été enregistré, réessaie.";
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({ success: true, reponses, resultat });
}

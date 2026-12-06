import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { isMissingTableError } from "@/lib/questionnaire-missing-table";
import { getCalculCalories, getRecettes } from "@/lib/ttl";
import { creneauDe, trierCreneaux, verifierBatchCooking, type BatchCooking, type CreneauId, type Semaine } from "@/lib/batch-cooking";

export const dynamic = "force-dynamic";

/**
 * Enregistre le batch cooking de la cliente connectée : son modèle, ses repas
 * et sa semaine. On ne garde que des recettes qui existent et qui vont bien
 * au repas choisi (un dessert ne devient pas un petit-déjeuner).
 */
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const [{ calcul }, recettes] = await Promise.all([getCalculCalories(user.id), getRecettes()]);
  const plan = calcul?.resultat.planSportRegulier ?? null;

  const probleme = verifierBatchCooking(body, plan);
  if (probleme) return NextResponse.json({ error: probleme }, { status: 400 });
  const brut = body as BatchCooking;

  const parId = new Map(recettes.map((r) => [r.id, r]));
  const creneaux = trierCreneaux(brut.creneaux);
  const semaine: Semaine = {};
  for (const [g, menu] of Object.entries(brut.semaine)) {
    const propre: Partial<Record<CreneauId, string>> = {};
    for (const c of creneaux) {
      const r = menu[c] ? parId.get(menu[c]!) : undefined;
      if (r && r.categories.includes(creneauDe(c).categorie)) propre[c] = r.id;
    }
    if (Object.keys(propre).length) semaine[g] = propre;
  }
  const propre: BatchCooking = { modele: brut.modele, creneaux, semaine };

  const { error } = await createSupabaseAdminClient().from("ttl_batch_cooking").upsert(
    {
      user_id: user.id, ...propre, updated_at: new Date().toISOString(),
      // « Nouvelle semaine » : la liste de courses repart de zéro, plus rien n'est coché.
      ...(Object.keys(semaine).length === 0 ? { courses_cochees: [] } : {}),
    },
    { onConflict: "user_id" }
  );
  if (error) {
    const message = isMissingTableError(error)
      ? "Le batch cooking n'est pas encore activé, réessaie un peu plus tard."
      : "Erreur : ta semaine n'a pas été enregistrée, réessaie.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
  return NextResponse.json({ success: true, batchCooking: propre });
}

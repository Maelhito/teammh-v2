import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getTtlQuestionnaire } from "@/lib/ttl";
import type { PreRemplissage } from "@/lib/calories";

function nombreOuNull(v: unknown): number | null {
  if (v == null || v === "") return null;
  const n = Number(String(v).replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : null;
}

/**
 * Ce qu'on sait déjà de la cliente pour pré-remplir le calculateur : âge et
 * taille du questionnaire de départ, poids de sa dernière mesure (sinon celui
 * du questionnaire).
 */
export async function lirePreRemplissage(userId: string): Promise<PreRemplissage> {
  if (!userId) return { age: null, taille: null, poids: null };
  const admin = createSupabaseAdminClient();
  const [questionnaire, derniere] = await Promise.all([
    getTtlQuestionnaire(userId),
    admin.from("mesures").select("poids").eq("user_id", userId).not("poids", "is", null)
      .order("date", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const r = questionnaire.reponses ?? {};
  return {
    age: nombreOuNull(r.age),
    taille: nombreOuNull(r.taille),
    poids: nombreOuNull(derniere.data?.poids) ?? nombreOuNull(r.poids_actuel),
  };
}

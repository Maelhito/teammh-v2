import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getTtlQuestionnaire, getCalculCalories } from "@/lib/ttl";
import { lireBrouillon, type BrouillonDepart, type TtlFrein } from "@/lib/ttl-demarrage";

/** Le frein choisi sur la page de vente est enregistré en toutes lettres : on le relie au nouveau choix. */
const FREIN_PAGE_DE_VENTE: Record<string, TtlFrein> = {
  "Le manque de temps": "temps",
  "La motivation qui va et vient": "motivation",
  "Je ne sais pas par où commencer": "commencer",
  "L'alimentation": "alimentation",
};

/**
 * Tout ce qu'on sait déjà de la cliente, pour ne rien lui redemander à l'aveugle :
 *   - ses réponses (nouveau questionnaire, ou l'ancien du module 1)
 *   - son calcul de calories s'il existe (âge, taille, séances)
 *   - la page de vente (poids visé, frein)
 *   - sa dernière mesure (poids) — une cliente venue de TTM retrouve la sienne
 */
export async function lireDepartConnu(userId: string): Promise<BrouillonDepart> {
  if (!userId) return {};
  const admin = createSupabaseAdminClient();
  const [questionnaire, calories, objectifs, mesure] = await Promise.all([
    getTtlQuestionnaire(userId),
    getCalculCalories(userId),
    admin.from("ttl_objectifs").select("poids_vise, frein").eq("user_id", userId).maybeSingle(),
    admin.from("mesures").select("poids").eq("user_id", userId).not("poids", "is", null)
      .order("date", { ascending: false }).limit(1).maybeSingle(),
  ]);

  const venteFrein = objectifs.data?.frein ? FREIN_PAGE_DE_VENTE[objectifs.data.frein] : undefined;
  const depuisVente = lireBrouillon({
    poids_vise: objectifs.data?.poids_vise,
    ...(objectifs.data?.frein ? venteFrein ? { frein: venteFrein } : { frein: "autre", frein_autre: objectifs.data.frein } : {}),
  });
  const depuisCalcul = lireBrouillon(calories.calcul?.reponses ?? {});
  const depuisReponses = lireBrouillon(questionnaire.reponses ?? {});
  const depuisMesure = lireBrouillon({ poids_actuel: mesure.data?.poids });

  // Du moins fiable au plus fiable : chaque source écrase la précédente.
  return { ...depuisVente, ...depuisCalcul, ...depuisReponses, ...depuisMesure };
}

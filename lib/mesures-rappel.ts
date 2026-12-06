import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { INTERVALLE_JOURS } from "@/lib/mesures";

export interface RappelMesures {
  /** Vrai quand il est temps de saisir ses mesures (jamais fait, ou 14 jours passés). */
  du: boolean;
  /** Jours depuis la dernière saisie, ou null si elle n'a jamais pris ses mesures. */
  joursDepuis: number | null;
}

/**
 * Règle du rappel, partagée par l'accueil de la cliente et l'admin TTL.
 * Les deux dates sont des jours AAAA-MM-JJ ; `aujourdhui` est pris DANS LE
 * FUSEAU de la cliente. Écart en jours calendaires : pas d'effet du changement d'heure.
 */
export function calculerRappel(derniereDate: string | null, aujourdhui: string): RappelMesures {
  if (!derniereDate) return { du: true, joursDepuis: null };
  const jour = (s: string) => Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10));
  const joursDepuis = Math.round((jour(aujourdhui) - jour(derniereDate)) / 86_400_000);
  return { du: joursDepuis >= INTERVALLE_JOURS, joursDepuis };
}

/** Le rappel « C'est le jour de tes mesures » de l'accueil TTL. */
export async function getRappelMesures(userId: string, aujourdhui: string): Promise<RappelMesures> {
  const { data } = await createSupabaseAdminClient()
    .from("mesures").select("date").eq("user_id", userId)
    .order("date", { ascending: false }).limit(1).maybeSingle();
  return calculerRappel(data?.date ? String(data.date) : null, aujourdhui);
}

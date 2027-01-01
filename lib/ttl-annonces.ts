/** Annonces TTL (nouvelles recettes, nouveaux plans) : ce que partagent l'admin et l'app cliente. */

export type TtlAnnonceType = "recettes" | "plans" | "les_deux";

export interface TtlAnnonce {
  id: string;
  type: TtlAnnonceType;
  message: string;
  push: boolean;
  created_at: string;
  fin_at: string;
}

export const TTL_ANNONCE_TYPES: Record<TtlAnnonceType, { label: string; emoji: string; message: string; href: string }> = {
  recettes: { label: "Nouvelles recettes", emoji: "🥗", message: "De nouvelles recettes t'attendent", href: "/ttl/alimentation?onglet=recettes" },
  plans: { label: "Nouveaux plans", emoji: "📋", message: "Ton nouveau plan alimentaire est arrivé", href: "/ttl/alimentation?onglet=plans" },
  les_deux: { label: "Les deux", emoji: "🥗", message: "Nouveaux plans et nouvelles recettes sont arrivés", href: "/ttl/alimentation?onglet=plans" },
};

/** Le bandeau tient sur une ou deux lignes de téléphone. */
export const TTL_ANNONCE_MESSAGE_MAX = 80;
export const TTL_ANNONCE_DUREES = [1, 3, 7] as const;
export const TTL_ANNONCE_DUREE_DEFAUT = 3;

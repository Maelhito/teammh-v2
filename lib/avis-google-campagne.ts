import { aujourdhuiDans } from "@/lib/temps";

/**
 * ⭐ Campagne avis Google — éphémère, 3 jours.
 *
 * Un pop-up « Partage ton avis sur Google » s'ouvre sur l'accueil (TTM et TTL)
 * du 5 au 7 décembre 2026 inclus, compté dans le fuseau de chaque cliente,
 * pour toutes les clientes sauf celles listées ci-dessous.
 * À partir du 8 décembre, il ne s'affiche plus tout seul : rien à retirer.
 */
export const AVIS_CAMPAGNE_DEBUT = "2026-12-05";
export const AVIS_CAMPAGNE_FIN = "2026-12-07"; // inclus

/** Clientes à qui on ne montre pas le pop-up (demande de Mael, 5 décembre 2026). */
const CLIENTES_EXCLUES = new Set([
  "52e81dac-0167-4e11-a1c9-e051c8cef048", // Lolette Toulangui
  "a092ee9a-1d16-4a88-b143-0280f5f764cd", // Maroua Ahmadou
  "42b2c4ad-90d6-4c5f-9e79-0c41383a5fbe", // Lan Pham
]);

export const GOOGLE_REVIEW_URL = "https://g.page/r/CdeU5wDHz9JJEAE/review";

export function campagneAvisOuverte(
  fuseau: string,
  userId: string | null | undefined,
  instant: Date = new Date(),
): boolean {
  if (!userId || CLIENTES_EXCLUES.has(userId)) return false;
  const jour = aujourdhuiDans(fuseau, instant);
  return jour >= AVIS_CAMPAGNE_DEBUT && jour <= AVIS_CAMPAGNE_FIN;
}

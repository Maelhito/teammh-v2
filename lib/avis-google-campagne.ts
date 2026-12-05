import { aujourdhuiDans } from "@/lib/temps";

/**
 * ⭐ Campagne avis Google — éphémère, 3 jours.
 *
 * Un pop-up « Partage ton avis sur Google » s'ouvre sur l'accueil (TTM et TTL)
 * du 5 au 7 décembre 2026 inclus, compté dans le fuseau de chaque cliente, et
 * uniquement pour celles qui ont l'app depuis plus de 8 jours.
 * À partir du 8 décembre, il ne s'affiche plus tout seul : rien à retirer.
 */
export const AVIS_CAMPAGNE_DEBUT = "2026-12-05";
export const AVIS_CAMPAGNE_FIN = "2026-12-07"; // inclus
export const AVIS_ANCIENNETE_MIN_JOURS = 8;

export const GOOGLE_REVIEW_URL = "https://g.page/r/CdeU5wDHz9JJEAE/review";

export function campagneAvisOuverte(
  fuseau: string,
  compteCreeLe: string | null | undefined,
  instant: Date = new Date(),
): boolean {
  if (!compteCreeLe) return false;
  const jour = aujourdhuiDans(fuseau, instant);
  if (jour < AVIS_CAMPAGNE_DEBUT || jour > AVIS_CAMPAGNE_FIN) return false;
  const anciennete = instant.getTime() - new Date(compteCreeLe).getTime();
  return anciennete > AVIS_ANCIENNETE_MIN_JOURS * 24 * 60 * 60 * 1000;
}

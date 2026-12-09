import { redirect } from "next/navigation";
import { questionnaireDepartExige } from "@/lib/ttl-demarrage";
import {
  getOffreCliente,
  getTtlSubscription,
  getTtlQuestionnaire,
  isTtlSubscriptionActive,
  type OffreCliente,
  type TtlSubscription,
} from "@/lib/ttl";

/**
 * LA règle d'accès à TTL, en un seul endroit — la page de paiement s'appuie sur
 * la même, sans quoi les deux se renvoyaient la balle en boucle.
 *
 * Un abonnement, QUELLE QUE SOIT SON ORIGINE, fait foi. Y compris celui que le
 * coach crée à la main dans Stripe sur la carte déjà enregistrée d'une cliente
 * TTM : le jour où elle le résilie depuis l'app, son accès s'arrête à la fin de
 * la période payée, comme pour n'importe quel abonnement.
 *
 * Sans aucun abonnement, seule une inscription publique reste à la porte : une
 * offre attribuée depuis l'Admin est un accès offert, c'est la décision du
 * coach.
 */
export function accesTtlAccorde(
  offre: OffreCliente | null,
  abonnement: TtlSubscription | null
): boolean {
  if (!offre) return false;
  if (abonnement) return isTtlSubscriptionActive(abonnement);
  return !offre.paiement_requis;
}

interface RequireTtlAccessOptions {
  skipSubscriptionCheck?: boolean;
  /** Pages ouvertes avant le questionnaire de départ : l'accueil (qui l'affiche en pop-up), le paiement. */
  sansQuestionnaire?: boolean;
}

/**
 * Vérifie que l'utilisateur a bien l'offre TTL et qu'il y a droit
 * (voir `accesTtlAccorde`).
 *
 * Redirige vers /dashboard (mauvaise offre) ou /ttl/paiement (accès fermé).
 * Désactivé en dev pour permettre de tester sans compte Stripe réel.
 *
 * Puis, pour une cliente admise depuis la mise en service du questionnaire de départ
 * (questionnaireDepartExige), tant qu'il n'est pas envoyé : vers l'accueil /ttl, qui
 * l'affiche en pop-up. Qu'elle arrive de TTM ou de la page de vente (lib/ttl-demarrage.ts).
 * Jamais en aperçu coach : l'aperçu montre l'app telle que la cliente la voit.
 */
export async function requireTtlAccess(
  userId: string,
  isPreview: boolean,
  opts: RequireTtlAccessOptions = {}
): Promise<OffreCliente | null> {
  const isDev = process.env.NODE_ENV === "development";
  const verifierAbonnement = !isDev && !isPreview && !opts.skipSubscriptionCheck;
  // Les deux lectures en parallèle : chaque aller-retour vers la base se sent à chaque clic.
  const exigerQuestionnaire = !!userId && !isPreview && !opts.sansQuestionnaire;
  const [offre, abonnement, questionnaire] = await Promise.all([
    userId ? getOffreCliente(userId) : Promise.resolve(null),
    userId && verifierAbonnement ? getTtlSubscription(userId) : Promise.resolve(null),
    exigerQuestionnaire ? getTtlQuestionnaire(userId) : Promise.resolve(null),
  ]);

  if (!isDev && offre?.offre !== "TTL") {
    redirect("/dashboard");
  }

  if (verifierAbonnement) {
    if (!accesTtlAccorde(offre, abonnement)) {
      redirect("/ttl/paiement");
    }
  }

  if (questionnaire && !questionnaire.complet && questionnaireDepartExige(offre?.date_debut)) {
    redirect("/ttl");
  }

  return offre;
}

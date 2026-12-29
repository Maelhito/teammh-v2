import Stripe from "stripe";

/**
 * Deux comptes Stripe pendant la transition : Hong Kong (la base de tout) et
 * l'ancien compte français, le temps que ses derniers abonnements s'arrêtent.
 *
 * Hong Kong ne s'allume que si sa clé ET son secret de webhook sont là : sans
 * webhook, une cliente pourrait payer sans que son accès s'ouvre. Tant qu'il
 * manque l'un des deux, tout continue sur le compte français.
 */
export type CompteStripe = "hk" | "fr";

// On ne mémorise jamais une absence de clé : en dev, un module démarré avant
// que .env.local soit chargé restait bloqué sur "pas de Stripe".
const clients: Partial<Record<CompteStripe, Stripe>> = {};

export function getSecretWebhook(compte: CompteStripe): string | null {
  return (compte === "hk" ? process.env.STRIPE_HK_WEBHOOK_SECRET : process.env.STRIPE_WEBHOOK_SECRET) || null;
}

export function getStripeCompte(compte: CompteStripe): Stripe | null {
  const cle = compte === "hk" ? process.env.STRIPE_HK_SECRET_KEY : process.env.STRIPE_SECRET_KEY;
  if (!cle || (compte === "hk" && !getSecretWebhook("hk"))) return null;
  return (clients[compte] ??= new Stripe(cle));
}

/** Le compte des nouvelles ventes : Hong Kong dès qu'il est configuré. */
export function compteDesVentes(): CompteStripe {
  return getStripeCompte("hk") ? "hk" : "fr";
}

export function getStripe(): Stripe | null {
  return getStripeCompte(compteDesVentes());
}

export function estIntrouvable(err: unknown): boolean {
  return (err as { code?: string })?.code === "resource_missing";
}

/**
 * Lit un objet là où il existe : Hong Kong d'abord, puis la France. null si
 * aucun des deux ne le connaît. Toute autre erreur (réseau, clé…) remonte :
 * « je n'ai pas pu vérifier » ne doit jamais passer pour « ça n'existe pas ».
 */
export async function chercherDansLesComptes<T>(
  lire: (stripe: Stripe) => Promise<T>
): Promise<{ compte: CompteStripe; stripe: Stripe; objet: T } | null> {
  for (const compte of ["hk", "fr"] as const) {
    const stripe = getStripeCompte(compte);
    if (!stripe) continue;
    try {
      return { compte, stripe, objet: await lire(stripe) };
    } catch (err) {
      if (!estIntrouvable(err)) throw err;
    }
  }
  return null;
}

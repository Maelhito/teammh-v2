import { compteDesVentes, type CompteStripe } from "@/lib/stripe";

export interface TtlStripeOffer {
  slug: string;
  label: string;
  priceId: string | null;
}

/**
 * Le produit « Time To Live » du compte Hong Kong. TOUT abonnement sur ce
 * produit ouvre TTL, quel que soit son tarif : 6 000 XPF (tarif normal) ou
 * 4 000 XPF (tarif particulier, volontairement absent des offres ci-dessous
 * pour ne jamais s'afficher sur la page de paiement).
 */
export const PRODUIT_TTL_HK = "prod_Vtkt1INS8TXid5";
const PRIX_TTL_HK = "price_1UrxNrF7Iao1VUhRm08zdTVr";

export function getTtlStripeOffers(compte: CompteStripe = compteDesVentes()): TtlStripeOffer[] {
  if (compte === "hk") return [{ slug: "standard", label: "Offre standard", priceId: PRIX_TTL_HK }];
  return [
    { slug: "standard", label: "Offre standard", priceId: process.env.STRIPE_PRICE_TTL_STANDARD || null },
    { slug: "relance", label: "Offre de relance", priceId: process.env.STRIPE_PRICE_TTL_RELANCE || null },
  ];
}

export function getTtlStripeOffer(slug: string): TtlStripeOffer | null {
  return getTtlStripeOffers().find((o) => o.slug === slug) ?? null;
}

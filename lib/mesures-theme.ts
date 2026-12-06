import { ttlColors, ttlHeaderGradient } from "@/lib/ttl-theme";

/**
 * Couleurs de l'écran « Mes mesures », partagé entre TTM et TTL.
 *
 * Les deux apps lisent la même table `mesures` : une cliente passée de TTM à TTL
 * retrouve ses courbes d'avant, avec la même interface. Seules les couleurs
 * changent : TTM reste en sombre, TTL suit le mode jour / nuit de la cliente
 * (variables CSS) et n'a pas d'orange.
 */
export type MesuresVariante = "ttm" | "ttl";

export interface MesuresPalette {
  carte: string;
  carteBordure: string;
  champ: string;
  champBordure: string;
  texte: string;
  texteDoux: string;
  texteFaible: string;
  texteTresFaible: string;
  rouge: string;
  ok: string;
  erreur: string;
  /** Écart « dans le mauvais sens » (poids qui remonte) : pas d'orange côté TTL. */
  hausse: string;
  envoiEnCours: string;
  bandeau: string;
  ongletActifFond: string;
  optionFond: string;
  grille: string;
  /** Bulle de la valeur pointée sur la courbe. */
  bulleFond: string;
  bulleTexte: string;
}

export const MESURES_PALETTES: Record<MesuresVariante, MesuresPalette> = {
  ttm: {
    carte: "#111111",
    carteBordure: "#1a1a1a",
    champ: "#0D0D0D",
    champBordure: "#262626",
    texte: "#F5F5F0",
    texteDoux: "#9CA3AF",
    texteFaible: "#6B7280",
    texteTresFaible: "#4B5563",
    rouge: "#B22222",
    ok: "#4ADE80",
    erreur: "#F87171",
    hausse: "#F59E0B",
    envoiEnCours: "#F59E0B",
    bandeau: "linear-gradient(135deg, #7C2D12 0%, #B45309 100%)",
    ongletActifFond: "rgba(178,34,34,0.15)",
    optionFond: "#1A1A1A",
    grille: "rgba(255,255,255,0.09)",
    bulleFond: "#F5F5F5",
    bulleTexte: "#0D0D0D",
  },
  ttl: {
    carte: ttlColors.card,
    carteBordure: ttlColors.cardBorder,
    champ: ttlColors.bg,
    champBordure: ttlColors.cardBorder,
    texte: ttlColors.text,
    texteDoux: ttlColors.textSoft,
    texteFaible: ttlColors.muted,
    texteTresFaible: ttlColors.muted,
    rouge: ttlColors.red,
    ok: ttlColors.green,
    erreur: ttlColors.error,
    hausse: ttlColors.redBright,
    envoiEnCours: ttlColors.redBright,
    bandeau: ttlHeaderGradient,
    ongletActifFond: "rgba(178,34,34,0.15)",
    optionFond: ttlColors.card,
    grille: ttlColors.veil,
    bulleFond: ttlColors.text,
    bulleTexte: ttlColors.bg,
  },
};

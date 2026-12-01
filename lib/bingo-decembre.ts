/**
 * 🎄 BINGO DE DÉCEMBRE 2026 — fonctionnalité ÉPHÉMÈRE
 *
 * Visible du 1er au 31 décembre 2026, dans le fuseau de chaque cliente.
 * À partir du 1er janvier 2027 (chez elle), tout disparaît de l'app cliente
 * et l'API refuse toute écriture.
 *
 * Tout le bingo vit dans des fichiers à lui :
 *   lib/bingo-decembre.ts            ← ce fichier (défis, dates, règles)
 *   lib/bingo-decembre-serveur.ts    ← lecture / écriture en base
 *   app/api/bingo-decembre/          ← l'API de la cliente
 *   components/bingo-decembre/       ← la grille et la cloche
 *   app/admin/bingo-decembre/        ← le suivi des gagnantes
 *   sql/bingo_decembre.sql           ← la table
 * + des insertions marquées « 🎄 Bingo de décembre » dans :
 *   app/dashboard/page.tsx (accueil TTM), app/ttl/page.tsx (accueil TTL),
 *   components/TtlHeader.tsx (prop `right`) et app/admin/AdminSidebar.tsx.
 * Pour le retirer définitivement : supprimer ces fichiers et ces insertions.
 *
 * Ce fichier est pur (aucune dépendance) : il sert côté serveur ET navigateur.
 */

// ─── Dates ────────────────────────────────────────────────────────────────────

/** Premier jour du bingo, chez la cliente (inclus). */
export const BINGO_DEBUT = "2026-12-01";
/** Premier jour SANS bingo, chez la cliente. */
export const BINGO_FIN = "2027-01-01";

/** La date du jour (AAAA-MM-JJ) dans un fuseau donné. */
function jourDans(fuseau: string, instant: Date): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { timeZone: fuseau, year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
  } catch {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "Pacific/Noumea", year: "numeric", month: "2-digit", day: "2-digit" }).format(instant);
  }
}

/**
 * Le bingo est-il ouvert pour cette personne, maintenant ?
 *
 * En développement (localhost), il est toujours ouvert pour pouvoir le
 * regarder avant le 1er décembre. En production, seule la date compte —
 * et après le 31 décembre il ne revient jamais.
 */
export function bingoOuvert(fuseau: string, instant: Date = new Date()): boolean {
  if (process.env.NODE_ENV === "development") return true;
  const jour = jourDans(fuseau, instant);
  return jour >= BINGO_DEBUT && jour < BINGO_FIN;
}

// ─── Les 25 défis, dans l'ordre exact de la grille ───────────────────────────

export interface Defi {
  /** 0 à 24 : ligne × 5 + colonne. */
  index: number;
  emoji: string;
  /** Libellé court affiché dans la case. */
  court: string;
  /** Texte complet du défi. */
  texte: string;
}

const DEFIS_BRUTS: [string, string, string][] = [
  // Ligne 1
  ["👟", "10\u00a0000 pas", "Faire minimum 10 000 pas dans une journée."],
  ["🥗", "Mon batch cooking", "Partager en photo ton batch cooking des 3 prochains jours."],
  ["😴", "8\u00a0h de sommeil", "Dormir au moins 8 heures une nuit."],
  ["💬", "Féliciter une guerrière", "Féliciter une guerrière de la team."],
  ["💧", "2\u00a0L d'eau", "Boire 2 litres d'eau dans la journée."],
  // Ligne 2
  ["🍑", "50 squats", "Faire 50 squats (ceux de ta séance du jour ne comptent pas)."],
  ["🥛", "Eau au réveil", "Boire un grand verre d'eau au réveil."],
  ["🧘", "Séance mobilité", "Faire une séance de mobilité."],
  ["🍽️", "Repas sans écran", "Manger un repas pendant 20 minutes minimum, sans écran et en étant attentive à tes signaux de faim et de satiété."],
  ["📖", "Ma recette préférée", "Partager ta recette préférée dans le mur des victoires de la communauté."],
  // Ligne 3
  ["🪜", "Les escaliers", "Prendre les escaliers ou monter des marches au moins une fois dans la journée."],
  ["🌿", "L'activité repoussée", "Faire une activité que tu repousses depuis longtemps (randonnée, massage, natation ou autre activité bien-être)."],
  ["💪", "Mes 3 séances", "Valider tes 3 séances de sport de la semaine."],
  ["🎯", "Objectif janvier", "Écrire un objectif personnel pour janvier."],
  ["🚶‍♀️", "1\u00a0h de marche", "Faire une marche d'une heure le jour d'un repas de fête."],
  // Ligne 4
  ["🤸‍♀️", "Étirements", "Faire une routine d'étirements."],
  ["🚰", "Eau avant les repas", "Boire un verre d'eau avant chaque repas de la journée."],
  ["📵", "Écran coupé", "Couper ton téléphone une heure avant d'aller dormir."],
  ["🗓️", "Organiser ma semaine", "Prendre 10 minutes pour organiser ta semaine."],
  ["🏆", "Ma fierté du mois", "Partager ta plus grande fierté de ce mois-ci."],
  // Ligne 5
  ["🧠", "À l'écoute de ma faim", "Faire une journée en respectant tes sensations de faim et de satiété (t'arrêter quand tu n'as plus faim)."],
  ["🌙", "Couchée à 22\u00a0h", "Te coucher à 22 h maximum."],
  ["💖", "Une action pour moi", "Réaliser une action que tu fais habituellement passer après tout le monde."],
  ["✨", "Mon astuce motivation", "Partager une astuce qui t'aide à rester motivée."],
  ["🎄", "Repas de fête à 100\u00a0%", "Profiter d'un repas de fête à 100 %, en écoutant ta faim et sans culpabiliser."],
];

export const DEFIS: Defi[] = DEFIS_BRUTS.map(([emoji, court, texte], index) => ({ index, emoji, court, texte }));

export const TAILLE = 5;
export const NB_CASES = TAILLE * TAILLE;

export function estIndexValide(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n >= 0 && n < NB_CASES;
}

// ─── Les règles ───────────────────────────────────────────────────────────────

export type Orientation = "horizontale" | "verticale";

export interface Ligne {
  orientation: Orientation;
  /** 0 à 4 : numéro de la ligne (horizontale) ou de la colonne (verticale). */
  numero: number;
  /** Les 5 cases de la ligne. */
  cases: number[];
  /** Moment où la ligne a été complétée : la coche la plus récente de ses 5 cases. */
  completeeLe: string;
}

export interface EtatBingo {
  /** Les cases cochées et le moment de leur coche (heure du serveur). */
  cochees: Record<number, string>;
  nbCochees: number;
  /**
   * Toutes les lignes complètes, horizontales ET verticales (jamais les
   * diagonales), de la plus ancienne à la plus récente. Elles se fêtent mais
   * ne donnent AUCUNE récompense.
   */
  lignesCompletes: Ligne[];
  /**
   * L'UNIQUE récompense : 1 mois offert sur le prochain renouvellement (N2)
   * pour la première cliente qui complète les 25 cases. Moment où la grille
   * a été complétée (la coche la plus récente), ou null.
   */
  grilleCompleteLe: string | null;
}

/** Ce que gagne la première qui complète la grille. */
export const RECOMPENSE = "1 mois offert sur ton prochain renouvellement (N2)";

function casesDeLaLigne(orientation: Orientation, numero: number): number[] {
  return Array.from({ length: TAILLE }, (_, i) =>
    orientation === "horizontale" ? numero * TAILLE + i : i * TAILLE + numero
  );
}

/** Les 10 lignes qui comptent : 5 horizontales, 5 verticales. Les diagonales n'en font PAS partie. */
export const LIGNES_POSSIBLES: { orientation: Orientation; numero: number; cases: number[] }[] = [
  ...Array.from({ length: TAILLE }, (_, n) => ({ orientation: "horizontale" as const, numero: n, cases: casesDeLaLigne("horizontale", n) })),
  ...Array.from({ length: TAILLE }, (_, n) => ({ orientation: "verticale" as const, numero: n, cases: casesDeLaLigne("verticale", n) })),
];

function plusRecent(dates: string[]): string {
  return dates.reduce((a, b) => (new Date(b).getTime() > new Date(a).getTime() ? b : a));
}

/**
 * Tout l'état du bingo se déduit des seules cases cochées et de leur heure.
 * Rien d'autre n'est stocké : décocher puis recocher recalcule tout, et il ne
 * peut pas y avoir de compteur désynchronisé.
 */
export function calculerBingo(cochees: Record<number, string>): EtatBingo {
  const propres: Record<number, string> = {};
  for (const [k, v] of Object.entries(cochees)) {
    const i = Number(k);
    if (estIndexValide(i) && v) propres[i] = v;
  }

  const lignesCompletes: Ligne[] = LIGNES_POSSIBLES
    .filter((l) => l.cases.every((c) => propres[c]))
    .map((l) => ({ ...l, completeeLe: plusRecent(l.cases.map((c) => propres[c])) }))
    .sort((a, b) => {
      const d = new Date(a.completeeLe).getTime() - new Date(b.completeeLe).getTime();
      if (d !== 0) return d;
      if (a.orientation !== b.orientation) return a.orientation === "horizontale" ? -1 : 1;
      return a.numero - b.numero;
    });

  const nbCochees = Object.keys(propres).length;

  return {
    cochees: propres,
    nbCochees,
    lignesCompletes,
    grilleCompleteLe: nbCochees === NB_CASES ? plusRecent(Object.values(propres)) : null,
  };
}

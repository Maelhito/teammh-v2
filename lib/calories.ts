/**
 * Calculateur d'apport journalier des clientes TTL (module 3 du parcours).
 *
 * Méthode :
 *   1. Métabolisme de base — Mifflin-St Jeor, version femme :
 *      10 × poids (kg) + 6,25 × taille (cm) − 5 × âge − 161
 *   2. Dépense hors sport = métabolisme de base × facteur de la journée de travail
 *   3. + les calories des séances : (MET − 1) × poids × 0,75 h par séance de 45 min,
 *      ramenées à la journée (÷ 7). On ne compte que le surplus au-dessus du repos
 *      (MET − 1), puisque le repos est déjà dans le métabolisme de base.
 *   4. Perte de poids : −15 % ; maintien : 0 %. Jamais sous le métabolisme de base :
 *      ni l'objectif calorique, ni le plan alimentaire conseillé.
 *
 * Deux objectifs sont donnés : « 0 à 1 séance par semaine » (calculé sur 0,5)
 * et « 2 à 3 séances par semaine » (calculé sur 2,5). Le second est celui mis
 * en avant dans l'onglet Alimentation.
 *
 * Fonctions pures, utilisées à la fois dans le navigateur et par l'API, qui
 * refait toujours le calcul elle-même.
 */

export const JOURNEES = [
  { id: "sedentaire", facteur: 1.2, label: "Sédentaire", detail: "Principalement assise : bureau, télétravail, accueil, conduite…", pas: "Moins de 6 000 pas", recommande: true, bloque: false },
  { id: "legere", facteur: 1.35, label: "Légèrement active", detail: "Un peu de marche dans la journée : enseignante, commerce, coiffeuse…", pas: "6 000 à 10 000 pas", recommande: false, bloque: false },
  { id: "moderee", facteur: 1.5, label: "Modérément active", detail: "Debout la plupart de la journée : infirmière, serveuse, aide-soignante…", pas: "10 000 à 12 000 pas", recommande: false, bloque: false },
  { id: "elevee", facteur: 1.65, label: "Très active", detail: "Travail physique : construction, agriculture, déménagement…", pas: "Plus de 12 000 pas", recommande: false, bloque: true },
] as const;

export const FREQUENCES = [
  { id: "jamais", label: "Jamais" },
  { id: "rarement", label: "Rarement", detail: "moins d'1 fois par semaine" },
  { id: "1-2", label: "1 à 2 fois par semaine" },
  { id: "3-4", label: "3 à 4 fois par semaine" },
] as const;

/** Intensité des séances. MET : dépense pendant l'effort, en multiples du repos. */
export const INTENSITES = [
  { id: "leger", met: 3.5, label: "Léger", detail: "Marche, yoga, étirements, vélo tranquille…" },
  { id: "modere", met: 6, label: "Modéré", detail: "Salle de sport, natation, jogging, sport collectif ou de loisir…" },
] as const;

export const OBJECTIFS_CALORIES = [
  { id: "perte", facteur: 0.85, label: "Perte de poids" },
  { id: "maintien", facteur: 1, label: "Maintien" },
] as const;

export type JourneeId = (typeof JOURNEES)[number]["id"];
export type FrequenceId = (typeof FREQUENCES)[number]["id"];
export type IntensiteId = (typeof INTENSITES)[number]["id"];
export type ObjectifCaloriesId = (typeof OBJECTIFS_CALORIES)[number]["id"];

/** Durée comptée pour une séance (décision de Mael, 6 déc. 2026). */
export const DUREE_SEANCE_H = 0.75;
/** Séances par semaine utilisées pour chacun des deux objectifs. */
export const SEANCES_PEU = 0.5;
export const SEANCES_REGULIER = 2.5;

export interface ReponsesCalcul {
  age: number;
  taille: number;
  poids: number;
  journee: JourneeId;
  frequence: FrequenceId;
  /** Absent quand la cliente ne fait jamais de sport. */
  intensite: IntensiteId | null;
  objectif: ObjectifCaloriesId;
}

export interface ResultatCalcul {
  metabolismeBase: number;
  /** Objectif calorique avec 0 à 1 séance par semaine. */
  peuDeSport: number;
  /** Objectif calorique avec 2 à 3 séances par semaine : celui mis en avant. */
  sportRegulier: number;
  /** Plans alimentaires les plus proches de chacun des deux objectifs. */
  planPeuDeSport: number;
  planSportRegulier: number;
}

/** Bornes acceptées : au-delà, le calcul n'a plus de sens. */
export const BORNES = {
  age: { min: 16, max: 85, unite: "ans" },
  taille: { min: 130, max: 210, unite: "cm" },
  poids: { min: 35, max: 250, unite: "kg" },
} as const;

/** Message d'erreur à montrer à la cliente, ou null si les réponses sont complètes. */
export function verifierReponses(r: Partial<Record<keyof ReponsesCalcul, unknown>>): string | null {
  const noms = { age: "ton âge", taille: "ta taille", poids: "ton poids" } as const;
  for (const cle of Object.keys(BORNES) as (keyof typeof BORNES)[]) {
    const v = r[cle];
    const b = BORNES[cle];
    if (typeof v !== "number" || !Number.isFinite(v)) return `Indique ${noms[cle]}.`;
    if (v < b.min || v > b.max) return `Vérifie ${noms[cle]} : entre ${b.min} et ${b.max} ${b.unite}.`;
  }
  const journee = JOURNEES.find((j) => j.id === r.journee);
  if (!journee || journee.bloque) return "Choisis comment se passe ta journée de travail.";
  if (!FREQUENCES.some((f) => f.id === r.frequence)) return "Indique ta fréquence d'exercice actuelle.";
  if (r.frequence !== "jamais" && !INTENSITES.some((i) => i.id === r.intensite)) return "Décris ton entraînement : léger ou modéré.";
  if (!OBJECTIFS_CALORIES.some((o) => o.id === r.objectif)) return "Choisis ton objectif.";
  return null;
}

function arrondir10(n: number): number {
  return Math.round(n / 10) * 10;
}

/**
 * Plan le plus proche ; à égale distance, le plus bas en perte de poids.
 * RÈGLE DE MAEL : jamais sous le métabolisme de base. Seuls les plans au moins
 * égaux au `plancher` sont proposés (s'il n'y en a aucun, le plus grand plan).
 */
export function planLePlusProche(apport: number, plans: readonly number[], versLeBas: boolean, plancher = 0): number {
  const tous = [...plans].sort((a, b) => a - b);
  const autorises = tous.filter((p) => p >= plancher);
  const tries = autorises.length ? autorises : tous.slice(-1);
  let plan = tries[0] ?? apport;
  for (const p of tries) {
    const ecart = Math.abs(p - apport);
    const meilleur = Math.abs(plan - apport);
    if (ecart < meilleur || (ecart === meilleur && !versLeBas)) plan = p;
  }
  return plan;
}

export function calculerCalories(r: ReponsesCalcul, plans: readonly number[]): ResultatCalcul {
  const journee = JOURNEES.find((j) => j.id === r.journee) ?? JOURNEES[0];
  const objectif = OBJECTIFS_CALORIES.find((o) => o.id === r.objectif) ?? OBJECTIFS_CALORIES[0];
  // Les séances TTL sont du renforcement : sans sport aujourd'hui, on les compte en « modéré ».
  const intensite = INTENSITES.find((i) => i.id === r.intensite) ?? INTENSITES[1];

  const metabolismeBase = 10 * r.poids + 6.25 * r.taille - 5 * r.age - 161;
  const horsSport = metabolismeBase * journee.facteur;
  const parSeance = (intensite.met - 1) * r.poids * DUREE_SEANCE_H;

  const objectifPour = (seancesParSemaine: number) => {
    const depense = horsSport + (parSeance * seancesParSemaine) / 7;
    return arrondir10(Math.max(depense * objectif.facteur, metabolismeBase));
  };

  const peuDeSport = objectifPour(SEANCES_PEU);
  const sportRegulier = objectifPour(SEANCES_REGULIER);
  const versLeBas = objectif.id === "perte";

  return {
    metabolismeBase: arrondir10(metabolismeBase),
    peuDeSport,
    sportRegulier,
    planPeuDeSport: planLePlusProche(peuDeSport, plans, versLeBas, metabolismeBase),
    planSportRegulier: planLePlusProche(sportRegulier, plans, versLeBas, metabolismeBase),
  };
}

/** Valeurs déjà connues de la cliente (questionnaire de départ, dernière mesure). */
export interface PreRemplissage {
  age: number | null;
  taille: number | null;
  poids: number | null;
}

/** Le calcul enregistré pour une cliente (table ttl_calories). */
export interface CalculEnregistre {
  reponses: ReponsesCalcul;
  resultat: ResultatCalcul;
  updated_at: string;
}

/**
 * Batch cooking TTL (onglet « Ma semaine » de l'Alimentation). Règles de Mael (6 déc. 2026) :
 *
 * - La cliente choisit UN modèle de batch cooking, qui lui reste attitré :
 *     5-2   : lundi → vendredi le même menu, samedi-dimanche le même menu
 *     4-3   : lundi → jeudi, puis vendredi → dimanche
 *     3-2-2 : lundi → mercredi, jeudi-vendredi, samedi-dimanche
 * - Elle choisit les repas qu'elle mange (petit-déjeuner, midi, soir, desserts, collation) :
 *   5 au plus, 4 au plus avec un plan à 1 400 kcal.
 * - Une recette choisie pour un jour remplit tous les jours du même menu.
 * - Sa journée doit tomber à 100 kcal près sur son plan conseillé (module 3),
 *   sinon on l'avertit qu'elle ne rentre pas dans ses macros.
 *
 * Fonctions pures, utilisées dans le navigateur et par l'API.
 */

import type { TtlRecette, TtlRecetteCategorie } from "@/lib/ttl";

export const JOURS = ["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"] as const;
export const JOURS_COURTS = ["L", "M", "M", "J", "V", "S", "D"] as const;

export const MODELES = [
  { id: "5-2", detail: "Lundi → vendredi, puis le week-end", groupes: [[0, 1, 2, 3, 4], [5, 6]] },
  { id: "4-3", detail: "Lundi → jeudi, puis vendredi → dimanche", groupes: [[0, 1, 2, 3], [4, 5, 6]] },
  { id: "3-2-2", detail: "Lundi → mercredi, jeudi-vendredi, puis le week-end", groupes: [[0, 1, 2], [3, 4], [5, 6]] },
] as const;
export type ModeleId = (typeof MODELES)[number]["id"];

/** Les repas possibles, dans l'ordre de la journée. `court` porte son article (« ta collation »). */
export const CRENEAUX = [
  { id: "petit_dej", label: "Petit-déjeuner", court: "ton petit-déj", categorie: "petit_dej", emoji: "☕" },
  { id: "midi", label: "Repas du midi", court: "ton repas du midi", categorie: "repas", emoji: "🍽️" },
  { id: "dessert_midi", label: "Dessert du midi", court: "ton dessert du midi", categorie: "dessert", emoji: "🍮" },
  { id: "collation", label: "Collation", court: "ta collation", categorie: "collation", emoji: "🍎" },
  { id: "soir", label: "Repas du soir", court: "ton repas du soir", categorie: "repas", emoji: "🌙" },
  { id: "dessert_soir", label: "Dessert du soir", court: "ton dessert du soir", categorie: "dessert", emoji: "🍮" },
] as const satisfies readonly { id: string; label: string; court: string; categorie: TtlRecetteCategorie; emoji: string }[];
export type CreneauId = (typeof CRENEAUX)[number]["id"];

/** Écart toléré entre sa journée et son plan conseillé. */
export const ECART_MAX = 100;

/** 5 repas au plus ; 4 avec un plan à 1 400 kcal (5 repas y dépasseraient forcément). */
export function repasMax(plan: number | null): number {
  return plan != null && plan <= 1400 ? 4 : 5;
}
export const REPAS_MIN = 2;

/** Pour chaque menu (index du groupe de jours), la recette choisie à chaque repas. */
export type Semaine = Record<string, Partial<Record<CreneauId, string>>>;

export interface BatchCooking {
  modele: ModeleId;
  creneaux: CreneauId[];
  semaine: Semaine;
}

export function modeleDe(id: ModeleId) {
  return MODELES.find((m) => m.id === id) ?? MODELES[0];
}

export function creneauDe(id: CreneauId) {
  return CRENEAUX.find((c) => c.id === id) ?? CRENEAUX[0];
}

/** Le menu (groupe de jours) auquel appartient un jour (0 = lundi). */
export function groupeDuJour(modele: ModeleId, jour: number): number {
  return Math.max(0, modeleDe(modele).groupes.findIndex((g) => (g as readonly number[]).includes(jour)));
}

/** « lundi, mardi et mercredi » */
export function joursDuGroupe(modele: ModeleId, groupe: number): string {
  const noms = (modeleDe(modele).groupes[groupe] ?? []).map((j) => JOURS[j].toLowerCase());
  return noms.length > 1 ? `${noms.slice(0, -1).join(", ")} et ${noms[noms.length - 1]}` : noms[0] ?? "";
}

/** Les repas cochés, remis dans l'ordre de la journée. */
export function trierCreneaux(creneaux: readonly CreneauId[]): CreneauId[] {
  return CRENEAUX.map((c) => c.id).filter((id) => creneaux.includes(id));
}

/**
 * Changement de modèle : chaque nouveau menu reprend les recettes du menu
 * où tombait son premier jour. La semaine déjà remplie n'est pas perdue.
 */
export function convertirSemaine(semaine: Semaine, ancien: ModeleId, nouveau: ModeleId): Semaine {
  const resultat: Semaine = {};
  modeleDe(nouveau).groupes.forEach((jours, g) => {
    const source = semaine[String(groupeDuJour(ancien, jours[0]))];
    if (source) resultat[String(g)] = { ...source };
  });
  return resultat;
}

export interface BilanJour {
  total: number;
  /** Tous les repas cochés ont leur recette. */
  complet: boolean;
  /** Repas encore vides. */
  manquants: number;
  /** null : pas de plan conseillé connu, ou journée pas finie et pas encore trop haute. */
  verdict: "ok" | "trop" | "pas_assez" | null;
}

export function bilanJour(bc: BatchCooking, groupe: number, recettesParId: Map<string, TtlRecette>, plan: number | null): BilanJour {
  const menu = bc.semaine[String(groupe)] ?? {};
  let total = 0;
  let manquants = 0;
  for (const c of bc.creneaux) {
    const r = menu[c] ? recettesParId.get(menu[c]!) : undefined;
    if (r) total += r.calories ?? 0;
    else manquants++;
  }
  const complet = manquants === 0;
  let verdict: BilanJour["verdict"] = null;
  if (plan != null) {
    if (total > plan + ECART_MAX) verdict = "trop";
    else if (complet) verdict = total < plan - ECART_MAX ? "pas_assez" : "ok";
  }
  return { total, complet, manquants, verdict };
}

/** Vérifie ce qu'envoie le navigateur. Renvoie un message d'erreur, ou null. */
export function verifierBatchCooking(b: unknown, plan: number | null): string | null {
  const v = b as Partial<BatchCooking> | null;
  if (!v || !MODELES.some((m) => m.id === v.modele)) return "Choisis ton modèle de batch cooking.";
  if (!Array.isArray(v.creneaux) || v.creneaux.some((c) => !CRENEAUX.some((k) => k.id === c)) || new Set(v.creneaux).size !== v.creneaux.length) {
    return "Choisis les repas que tu manges.";
  }
  if (v.creneaux.length < REPAS_MIN) return `Choisis au moins ${REPAS_MIN} repas.`;
  if (v.creneaux.length > repasMax(plan)) return `${repasMax(plan)} repas au maximum avec ton plan.`;
  if (!v.semaine || typeof v.semaine !== "object" || Array.isArray(v.semaine)) return "Ta semaine est illisible, réessaie.";
  const nbGroupes = modeleDe(v.modele as ModeleId).groupes.length;
  for (const [g, menu] of Object.entries(v.semaine)) {
    if (!/^\d+$/.test(g) || Number(g) >= nbGroupes || !menu || typeof menu !== "object") return "Ta semaine est illisible, réessaie.";
    for (const [c, id] of Object.entries(menu)) {
      if (!CRENEAUX.some((k) => k.id === c) || typeof id !== "string") return "Ta semaine est illisible, réessaie.";
    }
  }
  return null;
}

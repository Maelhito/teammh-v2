/**
 * Questionnaire de départ Time To Live — OBLIGATOIRE à la première connexion,
 * qu'elle arrive de Time To Move ou de la page de vente. Il s'affiche en pop-up
 * devant l'accueil (components/TtlQuestionnaireDepart.tsx) tant qu'il n'est pas envoyé.
 *
 * C'est le mélange de l'ancien questionnaire de démarrage du module 1 (âge, taille,
 * poids, objectifs, sport, ce qui bloque, notes /10) et du profil ménopause (stade,
 * symptômes, priorité n°1). Le calculateur de calories reste à part, dans son module :
 * il relit âge, taille et poids d'ici pour se pré-remplir (mêmes noms de champs).
 *
 * Le quiz de la page de vente (poids, poids visé, frein) et la dernière mesure servent
 * à pré-remplir : on ne redemande jamais à l'aveugle ce qu'on sait déjà.
 *
 * Réponses en JSON dans ttl_questionnaire.reponses : aucune migration de base.
 */

import { BORNES, SEANCES_MAX } from "@/lib/calories";
import {
  TTL_STADES,
  TTL_SYMPTOMES,
  TTL_PRIORITES,
  type TtlStade,
  type TtlSymptome,
  type TtlPriorite,
  type TtlProfilMenopause,
} from "@/lib/ttl-menopause";

export const TTL_DEPART_VERSION = 2;

/**
 * DÉCISION DE MAEL (9 déc. 2026) : le pop-up obligatoire ne concerne QUE les clientes
 * admises en TTL à partir du 10 décembre 2026. Les clientes déjà inscrites ne le voient
 * pas et ne reçoivent aucune relance (pas de « rattrapage » sur les clientes en place).
 * La date de début TTL (offres_clientes.date_debut) est posée le jour de l'admission,
 * que ce soit par l'Admin (passage TTM → TTL) ou par la page de vente.
 */
export const TTL_QUESTIONNAIRE_OBLIGATOIRE_DEPUIS = "2026-12-10";

/** Cette cliente doit remplir le questionnaire de départ avant d'utiliser l'app. */
export function questionnaireDepartExige(dateDebutTtl: string | null | undefined): boolean {
  return !!dateDebutTtl && dateDebutTtl >= TTL_QUESTIONNAIRE_OBLIGATOIRE_DEPUIS;
}

export const TTL_DOULEURS = [
  { value: "genoux", emoji: "🦵", label: "Genoux" },
  { value: "dos", emoji: "🔙", label: "Dos" },
  { value: "epaules", emoji: "💪", label: "Épaules" },
  { value: "hanches", emoji: "🦴", label: "Hanches" },
  { value: "poignets", emoji: "✋", label: "Poignets" },
  { value: "aucune", emoji: "✅", label: "Rien de particulier" },
] as const;

export const TTL_FREINS = [
  { value: "temps", emoji: "⏱️", label: "Le manque de temps", sub: "Entre le travail, la maison et les autres, je passe en dernier" },
  { value: "motivation", emoji: "🔋", label: "Toute seule, je lâche", sub: "Ça part fort, puis ça retombe au bout de deux semaines" },
  { value: "commencer", emoji: "🧭", label: "Je ne sais pas quoi faire", sub: "Trop d'infos contradictoires, aucun plan clair" },
  { value: "alimentation", emoji: "🍽️", label: "Je ne sais pas quoi manger", sub: "J'ai l'impression de faire attention et rien ne bouge" },
  { value: "grignotage", emoji: "🍫", label: "Le grignotage du soir", sub: "Le canapé, le chocolat, « demain je m'y mets »" },
  { value: "autre", emoji: "✨", label: "Autre chose", sub: "Je te le dis en quelques mots" },
] as const;

export type TtlDouleur = (typeof TTL_DOULEURS)[number]["value"];
export type TtlFrein = (typeof TTL_FREINS)[number]["value"];

export interface ReponsesDepart {
  version: typeof TTL_DEPART_VERSION;
  // Toi
  age: number;
  taille: number;
  poids_actuel: number;
  poids_vise: number | null;
  // Ton corps aujourd'hui
  stade: TtlStade;
  symptomes: TtlSymptome[];
  priorite: TtlPriorite;
  /** Avec ses mots : ce qu'elle veut vraiment changer (facultatif) */
  objectif_texte: string | null;
  // Ta vie
  frequence: number;
  douleurs: TtlDouleur[];
  frein: TtlFrein;
  frein_autre: string | null;
  // Comment tu te sens (point de départ, pour mesurer les progrès)
  energie: number;
  sommeil: number;
  confiance: number;
}

/** Ce qu'on connaît déjà : chaque champ peut manquer. */
export type BrouillonDepart = Partial<Omit<ReponsesDepart, "version">>;

function nombre(v: unknown): number | null {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v === "string" && v.trim()) {
    const n = Number(v.replace(",", "."));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
function dans<T extends string>(liste: readonly { value: T }[] | readonly { id: T }[], v: unknown): T | null {
  for (const x of liste as readonly Record<string, unknown>[]) {
    const cle = (x.value ?? x.id) as T;
    if (cle === v) return cle;
  }
  return null;
}
function note(v: unknown): number | null {
  const n = nombre(v);
  return n != null && Number.isInteger(n) && n >= 1 && n <= 10 ? n : null;
}
function borne(v: unknown, b: { min: number; max: number }): number | null {
  const n = nombre(v);
  return n != null && n >= b.min && n <= b.max ? Math.round(n * 10) / 10 : null;
}

/**
 * Relit n'importe quelles réponses (nouvelles, anciennes, pré-remplissage) en ne
 * gardant que des valeurs valides. Sert au pré-remplissage ET au contrôle serveur.
 */
export function lireBrouillon(brut: unknown): BrouillonDepart {
  const r = (brut && typeof brut === "object" ? brut : {}) as Record<string, unknown>;
  const b: BrouillonDepart = {};
  const age = borne(r.age, BORNES.age); if (age != null) b.age = Math.round(age);
  const taille = borne(r.taille, BORNES.taille); if (taille != null) b.taille = Math.round(taille);
  const poids = borne(r.poids_actuel ?? r.poids, BORNES.poids); if (poids != null) b.poids_actuel = poids;
  const vise = borne(r.poids_vise, BORNES.poids); if (vise != null) b.poids_vise = vise;

  const stade = dans(TTL_STADES, r.stade); if (stade) b.stade = stade;
  if (Array.isArray(r.symptomes)) b.symptomes = TTL_SYMPTOMES.filter((s) => (r.symptomes as unknown[]).includes(s.value)).map((s) => s.value);
  const priorite = dans(TTL_PRIORITES, r.priorite); if (priorite) b.priorite = priorite;

  // Ancien questionnaire : « Aucune », « 1 », « 2 », « 3 », « 4 ou + »
  const anciennes: Record<string, number> = { Aucune: 0, "1": 1, "2": 2, "3": 3, "4 ou +": 4 };
  const freq = typeof r.seances_semaine === "string" && r.seances_semaine in anciennes ? anciennes[r.seances_semaine] : nombre(r.frequence);
  if (freq != null && Number.isInteger(freq) && freq >= 0 && freq <= SEANCES_MAX) b.frequence = freq;
  // « objectifs » : le texte libre de l'ancien questionnaire du module 1
  const texte = r.objectif_texte ?? r.objectifs;
  if (typeof texte === "string" && texte.trim()) b.objectif_texte = texte.trim().slice(0, 500);

  if (Array.isArray(r.douleurs)) {
    const d = TTL_DOULEURS.filter((x) => (r.douleurs as unknown[]).includes(x.value)).map((x) => x.value);
    // « Rien de particulier » exclut le reste
    b.douleurs = d.includes("aucune") ? ["aucune"] : d;
  }
  const frein = dans(TTL_FREINS, r.frein); if (frein) b.frein = frein;
  if (typeof r.frein_autre === "string" && r.frein_autre.trim()) b.frein_autre = r.frein_autre.trim().slice(0, 500);

  const e = note(r.energie); if (e != null) b.energie = e;
  const s = note(r.sommeil); if (s != null) b.sommeil = s;
  const c = note(r.confiance); if (c != null) b.confiance = c;
  return b;
}

/** Réponses complètes et valides, ou le message à montrer à la cliente. */
export function validerDepart(brut: unknown): { reponses: ReponsesDepart } | { erreur: string } {
  const b = lireBrouillon(brut);
  if (b.age == null) return { erreur: `Indique ton âge (entre ${BORNES.age.min} et ${BORNES.age.max} ans).` };
  if (b.taille == null) return { erreur: `Indique ta taille (entre ${BORNES.taille.min} et ${BORNES.taille.max} cm).` };
  if (b.poids_actuel == null) return { erreur: `Indique ton poids (entre ${BORNES.poids.min} et ${BORNES.poids.max} kg).` };
  if (!b.stade) return { erreur: "Dis-nous où tu en es." };
  if (!b.priorite) return { erreur: "Choisis ta priorité n°1." };
  if (b.frequence == null) return { erreur: "Indique combien de séances tu fais par semaine." };
  if (!b.douleurs || b.douleurs.length === 0) return { erreur: "Coche au moins une case pour tes articulations." };
  if (!b.frein) return { erreur: "Choisis ce qui te freine le plus." };
  if (b.energie == null || b.sommeil == null || b.confiance == null) return { erreur: "Donne une note de 1 à 10 à chaque ligne." };
  return {
    reponses: {
      version: TTL_DEPART_VERSION,
      age: b.age,
      taille: b.taille,
      poids_actuel: b.poids_actuel,
      poids_vise: b.poids_vise ?? null,
      stade: b.stade,
      symptomes: b.symptomes ?? [],
      priorite: b.priorite,
      objectif_texte: b.objectif_texte ?? null,
      frequence: b.frequence,
      douleurs: b.douleurs,
      frein: b.frein,
      frein_autre: b.frein === "autre" ? b.frein_autre ?? null : null,
      energie: b.energie,
      sommeil: b.sommeil,
      confiance: b.confiance,
    },
  };
}

/** Le profil ménopause contenu dans ses réponses (accueil, profil, page de fin). */
export function profilDepuisReponses(brut: unknown): TtlProfilMenopause | null {
  const b = lireBrouillon(brut);
  if (!b.stade && !b.priorite) return null;
  return { stade: b.stade ?? null, symptomes: b.symptomes ?? [], priorite: b.priorite ?? null };
}

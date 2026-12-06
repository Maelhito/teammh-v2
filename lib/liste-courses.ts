/**
 * Liste de courses TTL, calculée depuis la semaine de batch cooking.
 *
 * Chaque recette de la semaine est comptée autant de fois que de jours où elle
 * est mangée (une recette du menu « lundi → mercredi » compte 3 parts). Les
 * ingrédients de même nom sont additionnés, puis rangés par rayon.
 * Fonctions pures : utilisées par l'API et par l'aperçu local.
 */

import type { Ingredient, UniteCourse } from "@/lib/ingredients-pdf";
import { modeleDe, type BatchCooking } from "@/lib/batch-cooking";

export const RAYONS = [
  { id: "fruits_legumes", label: "Fruits et légumes", emoji: "🥬" },
  { id: "viandes_poissons", label: "Viandes et poissons", emoji: "🍗" },
  { id: "cremerie", label: "Crèmerie et œufs", emoji: "🥚" },
  { id: "boulangerie", label: "Pains et féculents", emoji: "🍞" },
  { id: "epicerie", label: "Épicerie", emoji: "🥫" },
  { id: "epices", label: "Épices et condiments", emoji: "🧂" },
  { id: "surgeles", label: "Surgelés", emoji: "🧊" },
] as const;
export type RayonId = (typeof RAYONS)[number]["id"];

const sansAccent = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe");

/** Mots-clés par rayon, du plus précis au plus large (le premier qui correspond gagne). */
const REGLES: [RayonId, RegExp][] = [
  ["surgeles", /surgele/],
  ["epices", /paprika|cumin|curcuma|curry|garam|cannelle|muscade|gingembre en poudre|origan|romarin seche|persil seche|herbes de provence|epices|piment|sel\b|poivre\b|bouillon|bouquet garni|levure|extrait de vanille|moutarde|mayonnaise|sauce soja|sauce poisson|vinaigre|vinaigrette|pesto|miso|capres|concentre de tomate|sauce tomate|pulpe de tomate|tomate concassee|guacamole|houmous/],
  ["viandes_poissons", /poulet|dinde|boeuf|steak|porc|jambon|bacon|lardons|canard|viande|prosciutto|saumon|thon|cabillaud|dorade|poisson|crevettes|sardines|truite|aiguillettes/],
  ["cremerie", /oeuf|\blait\b|fromage|cheddar|emmental|parmesan|mozzarella|feta|ricotta|chevre|cream cheese|cottage|skyr|yaourt|petit suisse|creme fraiche|beurre mou|tofu/],
  ["boulangerie", /pain|tortilla|bagel|muffin|wasa|crepe au sarrasin|pate feuilletee|pates|orzo|riz|quinoa|gnocchis|nouilles|vermicelles|feuille de|farine|flocons|weetabix|granola|fecule/],
  ["fruits_legumes", /tomate|courgette|poivron|oignon|echalote|ail|carotte|concombre|avocat|banane|pomme|poire|peche|kiwi|mangue|melon|citron|pamplemousse|figue|fruit|framboise|baies|salade|laitue|roquette|epinards|brocoli|chou|haricots verts|asperge|aubergine|betterave|champignons|patate douce|pomme de terre|courge|poireau|radis|legume|crudite|pousses|menthe|persil frais|coriandre|aneth|ciboulette|thym|basilic|herbes arom|gingembre frais|edamame|petits pois/],
];

export function rayonDe(nom: string): RayonId {
  const n = sansAccent(nom);
  return REGLES.find(([, re]) => re.test(n))?.[0] ?? "epicerie";
}

/** « Thon, bte. » → « Thon (boîte) » ; « Blanc de dinde tr. » → « Blanc de dinde (tranches) ». */
export function nomLisible(nom: string): string {
  return nom
    .replace(/,?\s*bte\.?\s*/i, " (boîte) ")
    .replace(/,\s*tr\.\s*(\p{L}+)/iu, " (tranches $1s)")
    .replace(/\s+tr\.(?=\s|$)/i, " (tranches)")
    .replace(/\bcarame$/i, "caramel")
    .replace(/\s+/g, " ")
    .trim();
}

/** Ce qu'on n'achète pas. */
const IGNORES = /^eau$/i;

export interface QuantiteCourse {
  quantite: number;
  unite: UniteCourse;
}

export interface Article {
  /** Clé stable (nom normalisé) : sert à garder la case cochée. */
  cle: string;
  nom: string;
  rayon: RayonId;
  quantites: QuantiteCourse[];
  /** Ingrédient « au choix » sans quantité. */
  aGout: boolean;
  /** Les recettes qui l'utilisent. */
  recettes: string[];
}

export interface RecetteIngredients {
  id: string;
  titre: string;
  ingredients: Ingredient[] | null;
}

export function cleArticle(nom: string): string {
  return sansAccent(nomLisible(nom)).replace(/[^a-z0-9%]+/g, " ").trim();
}

export function construireListe(batch: BatchCooking, recettes: RecetteIngredients[]): Article[] {
  const parId = new Map(recettes.map((r) => [r.id, r]));
  const articles = new Map<string, Article>();
  const groupes = modeleDe(batch.modele).groupes;

  groupes.forEach((jours, g) => {
    const menu = batch.semaine[String(g)] ?? {};
    for (const c of batch.creneaux) {
      const r = menu[c] ? parId.get(menu[c]!) : undefined;
      if (!r?.ingredients) continue;
      for (const ing of r.ingredients) {
        if (IGNORES.test(ing.nom.trim())) continue;
        const cle = cleArticle(ing.nom);
        const a = articles.get(cle) ?? { cle, nom: nomLisible(ing.nom), rayon: rayonDe(ing.nom), quantites: [], aGout: false, recettes: [] };
        if (ing.quantite != null && ing.unite) {
          const meme = a.quantites.find((q) => q.unite === ing.unite);
          if (meme) meme.quantite += ing.quantite * jours.length;
          else a.quantites.push({ quantite: ing.quantite * jours.length, unite: ing.unite });
        } else {
          a.aGout = true;
        }
        if (!a.recettes.includes(r.titre)) a.recettes.push(r.titre);
        articles.set(cle, a);
      }
    }
  });

  const ordre = RAYONS.map((r) => r.id as RayonId);
  return [...articles.values()].sort((a, b) => ordre.indexOf(a.rayon) - ordre.indexOf(b.rayon) || a.nom.localeCompare(b.nom, "fr"));
}

const fr = (n: number) => n.toLocaleString("fr-FR", { maximumFractionDigits: 1 });

/** « 450 g », « 1,2 kg », « 750 ml », « 3 » (pièces, arrondies au-dessus : on n'achète pas ½ oignon). */
export function formatQuantite(q: QuantiteCourse): string {
  if (q.unite === "u") return fr(Math.ceil(q.quantite - 1e-6));
  // Une pincée d'épices ou quelques feuilles d'herbes : on ne les pèse pas au magasin.
  if (q.quantite < 5) return "un peu";
  if (q.unite === "g") {
    if (q.quantite >= 1000) return `${fr(Math.round(q.quantite / 100) / 10)} kg`;
    return `${fr(q.quantite >= 20 ? Math.round(q.quantite / 5) * 5 : Math.round(q.quantite))} g`;
  }
  if (q.quantite >= 1000) return `${fr(Math.round(q.quantite / 100) / 10)} L`;
  return `${fr(q.quantite >= 20 ? Math.round(q.quantite / 5) * 5 : Math.round(q.quantite))} ml`;
}

/** Nombre de personnes qui mangent les repas de la semaine (en haut de la liste). */
export const PERSONNES_MAX = 8;

export function texteQuantites(a: Article, personnes = 1): string {
  const parties = a.quantites.map((q) => formatQuantite({ ...q, quantite: q.quantite * personnes }));
  if (a.aGout) parties.push("à ton goût");
  return parties.join(" + ");
}

/** La liste en texte, pour l'envoyer par message. */
export function listeEnTexte(articles: Article[], cochees: string[], personnes = 1): string {
  const lignes: string[] = [`🛒 Ma liste de courses TTL${personnes > 1 ? ` · pour ${personnes} personnes` : ""}`];
  for (const r of RAYONS) {
    const duRayon = articles.filter((a) => a.rayon === r.id && !cochees.includes(a.cle));
    if (!duRayon.length) continue;
    lignes.push("", `${r.emoji} ${r.label}`);
    for (const a of duRayon) lignes.push(`• ${a.nom} : ${texteQuantites(a, personnes)}`);
  }
  return lignes.join("\n");
}

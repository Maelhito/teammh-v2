/**
 * Lecture des ingrédients d'une fiche recette, dans le texte d'une page de PDF
 * de plan alimentaire (pdf.js → getTextContent).
 *
 * Sur la fiche, les ingrédients sont rangés en colonnes : un tiret seul « - »,
 * le nom à sa droite (parfois sur deux lignes), et la quantité juste en dessous,
 * écrite plus petit (« 70g », « 1/2 u(90g) », « 2 càc (10 ml) »…).
 * Les étapes de la recette commencent aussi par un tiret, mais collé au texte
 * (« -Faites cuire… ») : elles ne sont pas prises pour des ingrédients.
 */

export interface MorceauPdf {
  str: string;
  x: number;
  y: number;
  /** Hauteur du texte : le nom est plus grand que la quantité. */
  h: number;
}

export type UniteCourse = "g" | "ml" | "u";

export interface Ingredient {
  nom: string;
  /** Quantité pour une part, dans l'unité qui sert aux courses ; null si « au choix ». */
  quantite: number | null;
  unite: UniteCourse | null;
  /** La quantité telle qu'écrite sur la fiche. */
  texte: string;
}

export interface FicheIngredients {
  titre: string;
  kcal: number | null;
  ingredients: Ingredient[];
}

const nombre = (s: string): number => {
  const t = s.replace(",", ".").trim();
  const f = t.match(/^(\d+)\s*\/\s*(\d+)$/);
  return f ? Number(f[1]) / Number(f[2]) : Number(t);
};

/**
 * « 70g » → 70 g ; « 1/2 u(90g) » → 0,5 u ; « 1càs(20g) » → 20 g ; « 2 càc (10 ml) » → 10 ml.
 * Pour les pièces (« u »), on compte les pièces : on achète 2 œufs, pas 100 g d'œufs.
 */
export function lireQuantite(texte: string): { quantite: number | null; unite: UniteCourse | null } {
  const t = texte.replace(/\s+/g, " ").trim();
  const piece = t.match(/^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*u\b/i);
  if (piece) return { quantite: nombre(piece[1]), unite: "u" };
  const parenthese = t.match(/\(\s*(\d+(?:[.,]\d+)?)\s*(g|ml)\s*\)/i);
  if (parenthese) return { quantite: nombre(parenthese[1]), unite: parenthese[2].toLowerCase() as UniteCourse };
  const simple = t.match(/^(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+)\s*(g|ml|cl|kg|l)\b/i);
  if (simple) {
    const v = nombre(simple[1]);
    const u = simple[2].toLowerCase();
    if (u === "kg") return { quantite: v * 1000, unite: "g" };
    if (u === "l") return { quantite: v * 1000, unite: "ml" };
    if (u === "cl") return { quantite: v * 10, unite: "ml" };
    return { quantite: v, unite: u as UniteCourse };
  }
  return { quantite: null, unite: null };
}

const pareil = (a: number, b: number, tol: number) => Math.abs(a - b) <= tol;

export function lireFiche(morceaux: MorceauPdf[]): FicheIngredients | null {
  const utiles = morceaux.filter((m) => m.str.trim());
  if (!utiles.length) return null;

  // Titre : le texte le plus gros de la page.
  const hMax = Math.max(...utiles.map((m) => m.h));
  if (hMax < 16) return null;
  const titre = utiles
    .filter((m) => m.h >= hMax - 1)
    .sort((a, b) => b.y - a.y || a.x - b.x)
    .map((m) => m.str.trim())
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();

  const kcalTexte = utiles.find((m) => /^\d+\s*kcal$/i.test(m.str.trim()));
  const kcal = kcalTexte ? parseInt(kcalTexte.str, 10) : null;

  const tirets = utiles.filter((m) => m.str.trim() === "-");
  const hNom = tirets.length ? Math.max(...tirets.map((t) => t.h)) : 0;
  const ingredients: Ingredient[] = [];

  for (const tiret of tirets) {
    // Le nom, à droite du tiret sur la même ligne, puis sa suite éventuelle juste dessous.
    const premiere = utiles.find((m) => m !== tiret && pareil(m.y, tiret.y, 2) && m.x > tiret.x && m.x - tiret.x < 15 && m.str.trim() !== "-");
    if (!premiere) continue;
    // L'ingrédient suivant de la même colonne borne le nom et la quantité (la première
    // ligne d'une colonne est parfois bien plus espacée que les autres).
    const suivant = tirets
      .filter((t) => t !== tiret && pareil(t.x, tiret.x, 6) && t.y < tiret.y)
      .sort((a, b) => b.y - a.y)[0];
    // Un morceau à droite d'un autre tiret est le nom d'un autre ingrédient, pas une suite.
    const nomDUnAutre = (m: MorceauPdf) => tirets.some((t) => pareil(t.y, m.y, 2) && m.x > t.x && m.x - t.x < 15);
    const morceauxNom = [premiere];
    let bas = premiere;
    for (;;) {
      const ecartMax = suivant ? bas.y - suivant.y - 2 : 17;
      const suite = utiles.find((m) => !morceauxNom.includes(m) && m.h >= hNom - 0.5 && pareil(m.x, premiere.x, 6) && bas.y - m.y > 8 && bas.y - m.y < Math.min(ecartMax, 40) && m.str.trim() !== "-" && !m.str.trim().startsWith("-") && !nomDUnAutre(m));
      if (!suite) break;
      morceauxNom.push(suite);
      bas = suite;
    }
    // La quantité : plus petite, sous le nom, dans la même colonne, avant l'ingrédient suivant.
    const limite = suivant ? suivant.y : bas.y - 45;
    const quantite = utiles
      .filter((m) => m.h < hNom - 0.5 && m.y < bas.y && m.y > limite && bas.y - m.y < 45 && m.x >= tiret.x - 2 && m.x - tiret.x < 25 && /\d|au choix|qs/i.test(m.str))
      .sort((a, b) => b.y - a.y)[0];
    // « Crevettes cuites dé- cort. » : on recolle les mots coupés en fin de ligne.
    const nom = morceauxNom.map((m) => m.str.trim()).join(" ").replace(/\s+/g, " ").replace(/(\p{L})- (\p{L})/gu, "$1$2").trim();
    const texte = quantite ? quantite.str.replace(/\s+/g, " ").trim() : "";
    ingredients.push({ nom, texte, ...lireQuantite(texte) });
  }

  if (!ingredients.length) return null;
  // Ordre de lecture : colonne par colonne, de haut en bas.
  return { titre, kcal, ingredients };
}

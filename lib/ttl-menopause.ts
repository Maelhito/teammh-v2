/**
 * Profil ménopause Time To Live — trois questions du questionnaire de départ
 * (lib/ttl-demarrage.ts) qui font sentir à la cliente, dès la première minute,
 * que l'app est faite pour SON corps d'aujourd'hui.
 *
 *   1. Où elle en est (stade)
 *   2. Ce qui lui pèse en ce moment (symptômes, plusieurs choix)
 *   3. Sa priorité n°1 — elle remplace l'objectif générique dans l'en-tête de l'accueil
 *
 * Les textes reprennent les mots des clientes (avatar TTM, calls de vente et de suivi)
 * et le mécanisme des 3 VSL validées par Julie : hormones, muscle, sommeil et stress.
 * Règle des VSL : on ne dit jamais que les hormones « font grossir » à elles seules,
 * on n'est pas médecins, et on ne remplace ni le médecin ni la gynéco.
 *
 * Données de santé : stockées avec ses réponses (ttl_questionnaire), lues seulement
 * côté serveur, supprimées avec le compte.
 */

export const TTL_STADES = [
  { value: "perimenopause", emoji: "🌗", label: "Périménopause", sub: "Mes règles deviennent irrégulières, mon corps change" },
  { value: "menopause", emoji: "🌑", label: "Ménopause", sub: "Je n'ai plus mes règles depuis un an ou plus" },
  { value: "ne_sait_pas", emoji: "❓", label: "Je ne sais pas trop", sub: "Des changements, sans savoir où j'en suis" },
  { value: "pas_concernee", emoji: "🌱", label: "Pas encore concernée", sub: "Je veux prendre de l'avance" },
] as const;

export const TTL_SYMPTOMES = [
  { value: "ventre", emoji: "🎈", label: "Mon ventre gonfle, je le cache" },
  { value: "poids", emoji: "⚖️", label: "Je prends du poids alors que je fais attention" },
  { value: "nuits", emoji: "🌙", label: "Je me réveille la nuit, souvent vers 3 h" },
  { value: "bouffees", emoji: "🔥", label: "Des bouffées de chaleur" },
  { value: "sucre", emoji: "🍫", label: "Des envies de sucre en fin de journée" },
  { value: "fatigue", emoji: "🔋", label: "Le coup de barre, la fatigue" },
  { value: "articulations", emoji: "🦵", label: "Mal aux genoux, au dos, aux articulations" },
  { value: "humeur", emoji: "🌪️", label: "Je m'énerve plus vite qu'avant" },
] as const;

export const TTL_PRIORITES = [
  {
    value: "ventre",
    emoji: "🎯",
    label: "Perdre mon ventre",
    tagline: "Ton objectif : ton ventre. On renforce tout ton corps et on nourrit ton muscle, au lieu de te priver.",
  },
  {
    value: "poids",
    emoji: "⚖️",
    label: "Arrêter la prise de poids",
    tagline: "Ton objectif : que la balance redescende, sans te priver. Tu manges assez, tu renforces ton muscle.",
  },
  {
    value: "sommeil",
    emoji: "🌙",
    label: "Retrouver des nuits complètes",
    tagline: "Ton objectif : mieux dormir. Tes séances et un vrai dîner t'y aident, jour après jour.",
  },
  {
    value: "sucre",
    emoji: "🍫",
    label: "Calmer mes envies de sucre",
    tagline: "Ton objectif : ne plus craquer à 16 h. Des repas qui tiennent au corps, c'est là que tout se joue.",
  },
  {
    value: "force",
    emoji: "💪",
    label: "Me renforcer, protéger mes articulations",
    tagline: "Ton objectif : un corps plus solide. Chaque séance garde ton muscle et soulage tes articulations.",
  },
  {
    value: "energie",
    emoji: "⚡",
    label: "Retrouver mon énergie",
    tagline: "Ton objectif : retrouver ton énergie. Tu manges assez, tu bouges un peu chaque jour, et ça revient.",
  },
] as const;

export type TtlStade = (typeof TTL_STADES)[number]["value"];
export type TtlSymptome = (typeof TTL_SYMPTOMES)[number]["value"];
export type TtlPriorite = (typeof TTL_PRIORITES)[number]["value"];

export interface TtlProfilMenopause {
  stade: TtlStade | null;
  symptomes: TtlSymptome[];
  priorite: TtlPriorite | null;
}

/** La priorité proposée d'office : le premier symptôme coché qui a une priorité qui lui correspond. */
const PRIORITE_PAR_SYMPTOME: Partial<Record<TtlSymptome, TtlPriorite>> = {
  ventre: "ventre",
  poids: "poids",
  nuits: "sommeil",
  bouffees: "sommeil",
  sucre: "sucre",
  articulations: "force",
  fatigue: "energie",
};

export function prioriteSuggeree(symptomes: TtlSymptome[]): TtlPriorite | null {
  for (const s of symptomes) {
    const p = PRIORITE_PAR_SYMPTOME[s];
    if (p) return p;
  }
  return null;
}

export function stadeInfo(v: string | null | undefined) {
  return TTL_STADES.find((s) => s.value === v) ?? null;
}
export function symptomeInfo(v: string) {
  return TTL_SYMPTOMES.find((s) => s.value === v) ?? null;
}
export function prioriteInfo(v: string | null | undefined) {
  return TTL_PRIORITES.find((p) => p.value === v) ?? null;
}

/**
 * Ce qui se passe dans son corps, selon le stade. Repris du socle commun des 3 VSL :
 * les hormones changent l'endroit où le corps stocke, ce n'est pas une fatalité.
 */
export function explicationStade(stade: TtlStade | null): string {
  switch (stade) {
    case "perimenopause":
      return "Tes hormones commencent à baisser et à faire les montagnes russes. Ton corps stocke plus facilement sur le ventre, ton muscle fond plus vite et tes nuits se hachent. Ce n'est pas un manque de volonté : ce sont les réflexes de tes 30 ans qui ne marchent plus.";
    case "menopause":
      return "Tes hormones sont plus basses. Ton corps stocke plus facilement sur le ventre et la taille, et ton muscle fond plus vite : il dépense moins, même au repos. Ce n'est pas une fatalité : ce qui fait bouger la balance, c'est ce que tu fais au quotidien.";
    case "ne_sait_pas":
      return "Entre 40 et 55 ans, le corps change : les hormones baissent, le muscle fond plus vite, le sommeil et le stress pèsent plus. Pas besoin de savoir où tu en es pour agir : les bons gestes sont les mêmes. Si tu as un doute, ta gynéco peut faire le point avec toi.";
    case "pas_concernee":
      return "Tu prends de l'avance, et c'est la meilleure idée : garder ton muscle et de bonnes habitudes maintenant, c'est ce qui rendra le passage de la ménopause beaucoup plus simple.";
    default:
      return "Entre 40 et 55 ans, le corps change : les hormones baissent, le muscle fond plus vite, le sommeil et le stress pèsent plus. Les réflexes de tes 30 ans ne suffisent plus, alors on les change ensemble.";
  }
}

export interface TtlLevier {
  emoji: string;
  titre: string;
  texte: string;
  href: string;
  lien: string;
}

/** Les trois leviers de la méthode, tournés vers sa priorité : ce que l'app fait pour elle. */
export function leviersPourProfil(profil: TtlProfilMenopause): TtlLevier[] {
  const p = profil.priorite;
  const s = new Set(profil.symptomes);

  const sport: TtlLevier = {
    emoji: "💪",
    titre: "Renforcer au lieu de t'épuiser",
    texte:
      p === "ventre"
        ? "Les abdos tous les matins ne font pas partir le ventre. Ton programme renforce tout ton corps, chez toi, pour garder ton muscle : c'est lui qui brûle, même au repos."
        : p === "force" || s.has("articulations")
          ? "Des séances de renforcement adaptées, chez toi, sans saut ni impact. Un muscle plus fort, ce sont des genoux et un dos qui souffrent moins."
          : p === "sommeil"
            ? "Trois séances de renforcement par semaine, plutôt le matin ou en journée. Le corps qui a travaillé dort mieux, et tu évites le cardio à jeun qui ajoute du stress."
            : "Trois séances de renforcement par semaine, chez toi. À partir de 40 ans, le muscle fond plus vite : le garder, c'est garder un corps qui dépense.",
    href: "/ttl/sport",
    lien: "Voir mon programme",
  };

  const assiette: TtlLevier = {
    emoji: "🍽️",
    titre: "Nourrir au lieu de priver",
    texte:
      p === "sucre" || s.has("sucre")
        ? "Les envies de 16 h viennent souvent d'un midi trop léger et des nuits courtes. Ton plan te donne de vrais repas, avec assez de protéines, pour arriver au soir sans craquer."
        : p === "poids"
          ? "Manger moins, c'est le piège : le corps va chercher dans ton muscle. Ton plan te donne ce dont ton corps a besoin, ni plus ni moins, avec tes menus et ta liste de courses."
          : "Des plans calculés pour toi, assez de protéines, des recettes que toute la famille mange, et ta liste de courses prête. Plus besoin de te demander quoi manger.",
    href: "/ttl/alimentation",
    lien: "Voir mon alimentation",
  };

  const suivi: TtlLevier =
    p === "ventre" || s.has("ventre")
      ? {
          emoji: "📏",
          titre: "Suivre ton tour de taille",
          texte: "Ton ventre bouge souvent avant la balance. Mesure ton tour de taille toutes les deux semaines : c'est là que tu verras tes premiers résultats.",
          href: "/ttl/mesures",
          lien: "Mes mesures",
        }
      : {
          emoji: "📈",
          titre: "Voir tes progrès",
          texte: "Poids, mensurations et photos toutes les deux semaines. Quand la balance hésite, le reste te montre que ça avance.",
          href: "/ttl/mesures",
          lien: "Mes mesures",
        };

  return [sport, assiette, suivi];
}

/** Rappel affiché sous les explications : notre rôle, et celui du médecin. */
export const TTL_MENOPAUSE_AVERTISSEMENT =
  "Time To Live ne remplace ni ton médecin ni ta gynéco. Notre rôle, c'est tout ce qui se joue entre deux rendez-vous : ton assiette, ton muscle, ton sommeil, ton stress.";

import type { TtlModule } from "@/lib/ttl";

/**
 * Le module « Comment calculer mon apport journalier » porte le calculateur de
 * calories. Repéré par son identifiant (et non par sa place ou son titre) : le
 * renommer ou le déplacer depuis l'admin ne casse rien.
 */
export const TTL_MODULE_CALCULATEUR_ID = "1ab30773-ca00-4d3f-b8c8-7c1c58f61a46";

/** Un devoir à faire dans le module, en plus des vidéos. */
export type TtlDevoir = "questionnaire" | "calculateur";

export interface TtlDevoirsFaits {
  questionnaire: boolean;
  calculateur: boolean;
}

export interface TtlEtatModule {
  /** Le module a du contenu (une vidéo, ou un devoir). Sinon : « Bientôt disponible », verrouillé. */
  pret: boolean;
  /** Le premier module porte le questionnaire de démarrage : c'est le premier devoir. */
  avecQuestionnaire: boolean;
  /** Devoir du module : questionnaire (module 1), calculateur de calories (module 3), ou aucun. */
  devoir: TtlDevoir | null;
  debloque: boolean;
  termine: boolean;
  /** Étapes faites / total (chaque vidéo, plus le devoir s'il y en a un). */
  faites: number;
  total: number;
}

/**
 * Parcours linéaire imposé :
 *   - le module 1 contient le questionnaire de démarrage : il est terminé quand
 *     ses vidéos sont vues ET le questionnaire rempli ;
 *   - le module « apport journalier » contient le calculateur de calories : il
 *     est terminé quand ses vidéos sont vues ET le calcul enregistré ;
 *   - un module s'ouvre quand tous les modules prêts avant lui sont terminés ;
 *   - un module sans vidéo ni devoir n'est pas encore prêt : il reste verrouillé
 *     (« Bientôt disponible ») jusqu'à ce qu'on y ajoute une vidéo depuis
 *     l'admin, mais il NE bloque PAS la suite : on passe au module d'après.
 *
 * Une cliente qui a déjà commencé un module (une vidéo vue, ou son devoir fait)
 * le garde ouvert : un changement de règle ne la renvoie jamais en arrière.
 */
export function computeTtlParcours(
  modules: Pick<TtlModule, "id" | "videos">[],
  watchedIds: Set<string>,
  devoirsFaits: TtlDevoirsFaits
): TtlEtatModule[] {
  const etats: TtlEtatModule[] = [];
  // Tous les modules prêts rencontrés jusqu'ici sont terminés (les « bientôt disponibles » sont sautés).
  let precedentsTermines = true;
  modules.forEach((m, i) => {
    const avecQuestionnaire = i === 0;
    const devoir: TtlDevoir | null = avecQuestionnaire ? "questionnaire" : m.id === TTL_MODULE_CALCULATEUR_ID ? "calculateur" : null;
    const pret = m.videos.length > 0 || devoir !== null;
    const vues = m.videos.filter((v) => watchedIds.has(v.id)).length;
    const devoirFait = !!devoir && devoirsFaits[devoir];
    const faites = vues + (devoirFait ? 1 : 0);
    const total = m.videos.length + (devoir ? 1 : 0);
    const termine = pret && faites === total;
    const dejaCommence = vues > 0 || devoirFait;
    const debloque = pret && (precedentsTermines || dejaCommence);
    if (pret && !termine) precedentsTermines = false;
    etats.push({ pret, avecQuestionnaire, devoir, debloque, termine, faites, total });
  });
  return etats;
}

/** Le parcours de démarrage est fini : tous les modules disponibles sont terminés. */
export function ttlParcoursTermine(etats: TtlEtatModule[]): boolean {
  const prets = etats.filter((e) => e.pret);
  return prets.length > 0 && prets.every((e) => e.termine);
}

import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { couvertureVideo } from "@/lib/youtube";
import { isMissingTableError } from "@/lib/questionnaire-missing-table";
import type { CalculEnregistre } from "@/lib/calories";
import type { BatchCooking } from "@/lib/batch-cooking";
import type { RecetteIngredients } from "@/lib/liste-courses";
import { joursEntre } from "@/lib/temps";

export interface TtlModuleVideo {
  id: string;
  module_id: string;
  titre: string;
  lien_youtube: string;
  cover_url: string | null;
  description: string | null;
  doc_url: string | null;
  doc_name: string | null;
  ordre: number;
}

export interface TtlModule {
  id: string;
  titre: string;
  ordre: number;
  videos: TtlModuleVideo[];
}

export interface TtlProgrammeVideo {
  id: string;
  programme_id: string;
  titre: string;
  lien_youtube: string;
  description: string | null;
  materiel: string[];
  cover_url: string | null;
  ordre: number;
}

export interface TtlProgramme {
  id: string;
  numero_mois: number;
  titre: string | null;
  /** Couverture du programme entier, affichée en tête de la partie Sport. */
  cover_url: string | null;
  videos: TtlProgrammeVideo[];
}

export type TtlRecetteCategorie = "repas" | "petit_dej" | "collation" | "dessert";

/** L'ordre de ces libellés est l'ordre d'affichage, côté coach comme côté cliente. */
export const TTL_RECETTE_CATEGORIE_LABELS: Record<TtlRecetteCategorie, string> = {
  repas: "Repas",
  petit_dej: "Petit-déjeuner",
  collation: "Collation",
  dessert: "Dessert",
};

/** Seuls le petit-déjeuner et la collation se déclinent en sucré / salé. */
export type TtlRecetteGout = "sucre" | "sale";

export const TTL_RECETTE_GOUT_LABELS: Record<TtlRecetteGout, string> = {
  sucre: "Sucré",
  sale: "Salé",
};

export function categorieAvecGout(categorie: TtlRecetteCategorie | null): boolean {
  return categorie === "petit_dej" || categorie === "collation";
}

/** Tranches de calories proposées pour chaque catégorie de recette. */
export const TTL_RECETTE_CALORIES: Record<TtlRecetteCategorie, number[]> = {
  repas: [400, 450, 500, 600],
  petit_dej: [400, 450, 500, 600],
  collation: [200, 250, 300],
  dessert: [100, 150],
};

/** Les calories permises pour une recette rangée dans toutes ces catégories à la fois. */
export function caloriesCommunes(categories: TtlRecetteCategorie[]): number[] {
  if (categories.length === 0) return [];
  const [premiere, ...autres] = categories;
  return TTL_RECETTE_CALORIES[premiere].filter((k) => autres.every((c) => TTL_RECETTE_CALORIES[c].includes(k)));
}

/**
 * Coche ou décoche une catégorie. Une catégorie sans aucune calorie en commun avec celles
 * déjà cochées (Collation avec Repas, par exemple) les remplace : une fiche n'a qu'une
 * seule valeur de calories.
 */
export function basculerCategorie(categories: TtlRecetteCategorie[], categorie: TtlRecetteCategorie): TtlRecetteCategorie[] {
  if (categories.includes(categorie)) return categories.filter((c) => c !== categorie);
  const ajout = (Object.keys(TTL_RECETTE_CATEGORIE_LABELS) as TtlRecetteCategorie[])
    .filter((c) => c === categorie || categories.includes(c));
  return caloriesCommunes(ajout).length > 0 ? ajout : [categorie];
}

/** Les fiches rangées avant les choix multiples n'ont que l'ancienne colonne `categorie`. */
export function lireRecette<T extends { categorie: TtlRecetteCategorie | null; categories: TtlRecetteCategorie[] | null }>(
  ligne: T,
): Omit<T, "categorie" | "categories"> & { categories: TtlRecetteCategorie[] } {
  const { categorie, categories, ...reste } = ligne;
  return { ...reste, categories: categories?.length ? categories : categorie ? [categorie] : [] };
}

/**
 * Clé de comparaison des recettes : le nom sans accent, sans ponctuation ni majuscule.
 * « Sauté de Poulet au Riz de Chou-Fleur » et « saute de poulet au riz de chou fleur »
 * sont la même recette, « Toast jambon-œuf » et « Toast jambon oeuf » aussi.
 */
export function cleRecette(titre: string): string {
  return titre
    .toLowerCase()
    // « œuf » et « oeuf », « nœud » et « noeud » : même mot.
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Une recette = une fiche photo (titre, ingrédients et macros sont sur l'image). */
export interface TtlRecette {
  id: string;
  titre: string;
  photo_url: string;
  miniature_url: string | null;
  /** Une même fiche peut être proposée à plusieurs moments (omelette : repas et petit-déjeuner). */
  categories: TtlRecetteCategorie[];
  gout: TtlRecetteGout | null;
  calories: number | null;
}

/** Les apports caloriques proposés, dans l'ordre d'affichage. */
export const TTL_PLAN_CALORIES = [1400, 1500, 1600, 1700, 1800, 2000] as const;

/** Ce que la cliente reçoit à l'ouverture de l'onglet : jamais le PDF, jamais toutes les pages. */
export interface TtlPlanAlimentaire {
  id: string;
  calories: number;
  numero: number;
  nb_pages: number;
}

/** Les pages d'un plan, chargées seulement quand la cliente l'ouvre. */
export interface TtlPlanPages {
  pages: string[];
  miniatures: string[];
}

export interface TtlCapsule {
  id: string;
  titre: string;
  lien_youtube: string;
  description: string | null;
  duree_minutes: number | null;
  cover_url: string | null;
  ordre: number;
  created_at: string;
}

export interface OffreCliente {
  offre: "TTM" | "TTL";
  date_debut: string;
  /**
   * true : l'offre vient d'une inscription publique, l'accès est conditionné à
   * un abonnement Stripe actif.
   * false : l'offre a été attribuée par l'admin — c'est sa décision, l'accès est
   * immédiat et aucun paiement n'est demandé.
   */
  paiement_requis: boolean;
}

export async function getOffreCliente(userId: string): Promise<OffreCliente | null> {
  const admin = createSupabaseAdminClient();

  const avecColonne = await admin
    .from("offres_clientes")
    .select("offre, date_debut, paiement_requis")
    .eq("user_id", userId)
    .maybeSingle();

  if (!avecColonne.error) {
    return avecColonne.data
      ? { ...avecColonne.data, paiement_requis: avecColonne.data.paiement_requis ?? false }
      : null;
  }

  // Repli tant que la migration n'est pas passée : personne n'est enfermé
  // dehors, on considère l'accès comme accordé.
  const { data } = await admin
    .from("offres_clientes")
    .select("offre, date_debut")
    .eq("user_id", userId)
    .maybeSingle();
  return data ? { ...data, paiement_requis: false } : null;
}

export async function getOnboardingModules(): Promise<TtlModule[]> {
  const admin = createSupabaseAdminClient();
  const [{ data: modules }, { data: videos }] = await Promise.all([
    admin.from("ttl_modules").select("*").order("ordre", { ascending: true }),
    admin.from("ttl_modules_videos").select("*").order("ordre", { ascending: true }),
  ]);
  return (modules ?? []).map((m) => ({
    ...m,
    videos: (videos ?? [])
      .filter((v) => v.module_id === m.id)
      .map((v) => ({ ...v, cover_url: couvertureVideo(v.cover_url, v.lien_youtube) })),
  }));
}

export async function getWatchedVideoIds(userId: string): Promise<Set<string>> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_modules_progress")
    .select("video_id")
    .eq("user_id", userId);
  return new Set((data ?? []).map((r) => r.video_id as string));
}

/** Réponses brutes (JSON) : lire avec lireBrouillon / profilDepuisReponses (lib/ttl-demarrage.ts). */
export type TtlReponses = Record<string, unknown>;

export interface TtlQuestionnaireEtat {
  reponses: TtlReponses | null;
  /** questionnaire de départ envoyé jusqu'au bout (completed_at) */
  complet: boolean;
}

/**
 * Le questionnaire de départ de la cliente (obligatoire, voir lib/ttl-demarrage.ts).
 * Si la table est absente, on le considère comme fait : personne ne reste bloquée
 * devant un questionnaire qu'elle ne peut pas enregistrer.
 */
export async function getTtlQuestionnaire(userId: string): Promise<TtlQuestionnaireEtat> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ttl_questionnaire")
    .select("reponses, completed_at")
    .eq("user_id", userId)
    .maybeSingle();
  if (error) return { reponses: null, complet: isMissingTableError(error) };
  const reponses = (data?.reponses ?? null) as TtlReponses | null;
  return { reponses, complet: !!data?.completed_at };
}

export interface TtlCaloriesEtat {
  calcul: CalculEnregistre | null;
  /** Le calcul est enregistré : c'est ce qui valide le devoir du module « apport journalier ». */
  fait: boolean;
}

/** Dernier calcul d'apport journalier de la cliente (module 3 du parcours). */
export async function getCalculCalories(userId: string): Promise<TtlCaloriesEtat> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ttl_calories")
    .select("reponses, resultat, updated_at")
    .eq("user_id", userId)
    .maybeSingle();
  // Table pas encore créée : on ne bloque pas le parcours (même règle que le questionnaire).
  if (error) return { calcul: null, fait: isMissingTableError(error) };
  return { calcul: (data as CalculEnregistre | null) ?? null, fait: !!data };
}

/** Son batch cooking (modèle, repas, semaine), ou null tant qu'elle n'a pas choisi son modèle. */
export async function getBatchCooking(userId: string): Promise<BatchCooking | null> {
  const { data, error } = await createSupabaseAdminClient()
    .from("ttl_batch_cooking")
    .select("modele, creneaux, semaine")
    .eq("user_id", userId)
    .maybeSingle();
  if (error || !data) return null;
  return data as BatchCooking;
}

/** Les ingrédients des recettes demandées (liste de courses). */
export async function getIngredientsRecettes(ids: string[]): Promise<RecetteIngredients[]> {
  if (!ids.length) return [];
  const { data, error } = await createSupabaseAdminClient()
    .from("ttl_recettes")
    .select("id, titre, ingredients_liste")
    .in("id", ids);
  if (error || !data) return [];
  return data.map((r) => ({ id: r.id, titre: r.titre, ingredients: (r.ingredients_liste as RecetteIngredients["ingredients"]) ?? null }));
}

/** Durée d'une période de programme sport : 4 semaines. */
const JOURS_PAR_PERIODE = 28;

/**
 * Jours écoulés depuis le démarrage, comptés en jours DE LA CLIENTE.
 *
 * `aujourdhui` est la date du jour chez elle (`aujourdhuiDans(fuseau)`). Avant,
 * l'écart se mesurait sur l'horloge du serveur (UTC) : la journée changeait à
 * 11h du matin à Nouméa et à 1h du matin à Paris.
 */
export function joursDepuisDebut(dateDebut: string, aujourdhui: string): number {
  const n = joursEntre(dateDebut.slice(0, 10), aujourdhui);
  return n < 0 ? 0 : n;
}

/**
 * Période de programme sport en cours (1-indexée) : une période = 4 semaines à partir
 * de la date de démarrage de la cliente. Chaque période a son programme.
 */
export function computeCurrentPeriode(dateDebut: string, aujourdhui: string): number {
  return Math.max(Math.floor(joursDepuisDebut(dateDebut, aujourdhui) / JOURS_PAR_PERIODE) + 1, 1);
}

/** Semaine en cours (1-4) à l'intérieur de la période en cours. */
export function computeCurrentSemaine(dateDebut: string, aujourdhui: string): number {
  const jours = joursDepuisDebut(dateDebut, aujourdhui) % JOURS_PAR_PERIODE;
  return Math.min(Math.max(Math.floor(jours / 7) + 1, 1), 4);
}

/**
 * Le programme de la période : celui que la cliente a choisi s'il existe encore, sinon
 * les programmes dans l'ordre de sortie (période 1 = le premier sorti, période 2 = le
 * deuxième…). Si elle a dépassé le dernier sorti, elle reste sur le dernier.
 */
export function programmeDeLaPeriode(
  programmes: TtlProgramme[],
  periode: number,
  choixId: string | null
): TtlProgramme | null {
  const choisi = choixId ? programmes.find((p) => p.id === choixId) : undefined;
  if (choisi) return choisi;
  const tries = [...programmes].sort((a, b) => a.numero_mois - b.numero_mois);
  return tries[Math.min(periode, tries.length) - 1] ?? null;
}

export async function getChoixProgramme(userId: string, periode: number): Promise<string | null> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_programme_choix")
    .select("programme_id")
    .eq("user_id", userId)
    .eq("periode", periode)
    .maybeSingle();
  return data?.programme_id ?? null;
}

export async function getProgrammes(): Promise<TtlProgramme[]> {
  const admin = createSupabaseAdminClient();
  const [{ data: programmes }, { data: videos }] = await Promise.all([
    admin.from("ttl_programmes").select("*").order("numero_mois", { ascending: true }),
    admin.from("ttl_videos").select("*").order("ordre", { ascending: true }),
  ]);
  return (programmes ?? []).map((p) => ({
    ...p,
    videos: (videos ?? [])
      .filter((v) => v.programme_id === p.id)
      .map((v) => ({ ...v, cover_url: couvertureVideo(v.cover_url, v.lien_youtube) })),
  }));
}

export async function getRecettes(): Promise<TtlRecette[]> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_recettes")
    .select("id, titre, photo_url, miniature_url, categorie, categories, gout, calories")
    .not("photo_url", "is", null)
    .order("created_at", { ascending: false });
  return (data ?? []).map(lireRecette);
}

/**
 * La recette du jour : tirée au hasard parmi les recettes disponibles, la même toute
 * la journée (le jour de la cliente, au format AAAA-MM-JJ), une autre le lendemain.
 */
export function recetteDuJour(recettes: TtlRecette[], jour: string): TtlRecette | null {
  if (recettes.length === 0) return null;
  // Tri par id : l'ordre ne dépend pas de la date d'ajout, le tirage reste stable dans la journée.
  const triees = [...recettes].sort((a, b) => a.id.localeCompare(b.id));
  let hash = 2166136261;
  for (const c of jour) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
  return triees[(hash >>> 0) % triees.length];
}

export async function getPlansAlimentaires(): Promise<TtlPlanAlimentaire[]> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_plans_alimentaires")
    .select("id, calories, numero, nb_pages")
    .order("calories", { ascending: true })
    .order("numero", { ascending: true });
  return data ?? [];
}

export async function getCapsules(): Promise<TtlCapsule[]> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_capsules")
    .select("*")
    .order("created_at", { ascending: false });
  return (data ?? []).map((c) => ({ ...c, cover_url: couvertureVideo(c.cover_url, c.lien_youtube) }));
}

export interface TtlSeanceProgress {
  video_id: string;
  periode: number;
  semaine: number;
}

export async function getSeancesProgress(userId: string): Promise<TtlSeanceProgress[]> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_seances_progress")
    .select("video_id, periode, semaine")
    .eq("user_id", userId);
  return data ?? [];
}

export async function getObjectif(userId: string): Promise<string | null> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_objectifs")
    .select("objectif")
    .eq("user_id", userId)
    .maybeSingle();
  return data?.objectif ?? null;
}

/** 0=dimanche … 6=samedi, comme Date.getDay() */
export async function getJoursEntrainement(userId: string): Promise<number[]> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_objectifs")
    .select("jours_entrainement")
    .eq("user_id", userId)
    .maybeSingle();
  return (data?.jours_entrainement ?? []).map((j: string) => Number(j));
}

export async function setJoursEntrainement(userId: string, jours: number[]): Promise<void> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_objectifs")
    .update({ jours_entrainement: jours.map(String) })
    .eq("user_id", userId)
    .select("user_id");

  // Aucune ligne ttl_objectifs pour cette cliente (ex: offre assignée manuellement,
  // jamais passée par /inscription-ttl) → update() ne fait rien, il faut créer la ligne.
  if (!data || data.length === 0) {
    await admin.from("ttl_objectifs").insert({
      user_id: userId,
      objectif: "",
      jours_entrainement: jours.map(String),
    });
  }
}

export interface TtlSubscription {
  user_id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string | null;
  offer_slug: string | null;
  status: string;
  current_period_end: string | null;
}

export async function getTtlSubscription(userId: string): Promise<TtlSubscription | null> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_subscriptions")
    .select("*")
    .eq("user_id", userId)
    .maybeSingle();
  return data ?? null;
}

export function isTtlSubscriptionActive(sub: TtlSubscription | null): boolean {
  if (!sub) return false;
  return sub.status === "active" || sub.status === "trialing";
}

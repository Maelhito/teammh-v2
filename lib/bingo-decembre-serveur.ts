/**
 * 🎄 Bingo de décembre — accès à la base (serveur uniquement).
 * Voir lib/bingo-decembre.ts pour les règles et la liste des fichiers.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { bingoOuvert, calculerBingo, estIndexValide, type EtatBingo } from "@/lib/bingo-decembre";

export const TABLE_BINGO = "bingo_decembre_cases";

// ─── Localhost uniquement : tant que la table n'existe pas ────────────────────
// En développement, si le SQL n'a pas encore été lancé dans Supabase, la grille
// est gardée en mémoire du serveur local (perdue au redémarrage) au lieu de
// disparaître. Jamais actif en production : là, sans table, pas de bingo.
const globale = globalThis as unknown as { __bingoMemoireLocale?: Map<string, Record<number, string>> };
function memoireLocale(): Map<string, Record<number, string>> {
  return (globale.__bingoMemoireLocale ??= new Map());
}
function enLocalSansTable(e: unknown): boolean {
  return process.env.NODE_ENV === "development" && tableBingoAbsente(e);
}

/** Les cases cochées d'UNE personne : { index: heure de la coche }. */
export async function lireCasesBingo(admin: SupabaseClient, userId: string): Promise<Record<number, string>> {
  if (!userId) return {};
  const { data, error } = await admin
    .from(TABLE_BINGO)
    .select("case_index, cochee_le")
    .eq("user_id", userId);
  if (error && enLocalSansTable(error)) return { ...(memoireLocale().get(userId) ?? {}) };
  if (error) throw error;
  const cases: Record<number, string> = {};
  for (const r of data ?? []) {
    if (estIndexValide(r.case_index)) cases[r.case_index] = r.cochee_le;
  }
  return cases;
}

/**
 * Cocher ou décocher UNE case de la personne connectée.
 * Recocher une case déjà cochée ne change pas son heure (pas de double coche).
 */
export async function basculerCaseBingo(admin: SupabaseClient, userId: string, index: number, cochee: boolean): Promise<void> {
  if (!userId || !estIndexValide(index)) throw new Error("Case invalide");
  const { error } = cochee
    ? await admin
        .from(TABLE_BINGO)
        .upsert({ user_id: userId, case_index: index }, { onConflict: "user_id,case_index", ignoreDuplicates: true })
    : await admin.from(TABLE_BINGO).delete().eq("user_id", userId).eq("case_index", index);
  if (error && enLocalSansTable(error)) {
    const cases = memoireLocale().get(userId) ?? {};
    if (cochee) cases[index] ??= new Date().toISOString();
    else delete cases[index];
    memoireLocale().set(userId, cases);
    return;
  }
  if (error) throw error;
}

/** Toutes les cases de toutes les participantes — réservé à la page admin. */
export async function lireToutesLesCasesBingo(admin: SupabaseClient): Promise<Map<string, Record<number, string>>> {
  const parPersonne = new Map<string, Record<number, string>>();
  const PAGE = 1000;
  for (let debut = 0; ; debut += PAGE) {
    const { data, error } = await admin
      .from(TABLE_BINGO)
      .select("user_id, case_index, cochee_le")
      .order("user_id")
      .order("case_index")
      .range(debut, debut + PAGE - 1);
    if (error && enLocalSansTable(error)) return new Map(memoireLocale());
    if (error) throw error;
    for (const r of data ?? []) {
      if (!estIndexValide(r.case_index)) continue;
      const cases = parPersonne.get(r.user_id) ?? {};
      cases[r.case_index] = r.cochee_le;
      parPersonne.set(r.user_id, cases);
    }
    if (!data || data.length < PAGE) break;
  }
  return parPersonne;
}

/**
 * Ce qu'il faut à l'écran d'accueil : la grille de la cliente, ou null si le
 * bingo ne doit pas s'afficher (hors décembre, table absente, erreur).
 * Ne lève JAMAIS d'erreur : un souci de bingo ne doit pas casser l'accueil.
 */
export async function chargerBingoAccueil(admin: SupabaseClient, userId: string, fuseau: string): Promise<EtatBingo | null> {
  if (!userId || !bingoOuvert(fuseau)) return null;
  try {
    return calculerBingo(await lireCasesBingo(admin, userId));
  } catch {
    return null;
  }
}

/** La table n'existe pas encore (le SQL n'a pas été lancé dans Supabase). */
export function tableBingoAbsente(e: unknown): boolean {
  const err = e as { code?: string; message?: string } | null;
  const message = err?.message ?? "";
  return err?.code === "42P01" || err?.code === "PGRST205" || (/bingo_decembre_cases/.test(message) && /exist|find/i.test(message));
}

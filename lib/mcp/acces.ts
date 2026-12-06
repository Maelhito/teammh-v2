import type { User } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { ADMIN_EMAIL } from "@/lib/is-admin";
import { proprietaireDuTest } from "@/lib/cliente-test";
import { verifier } from "./jetons";

/**
 * Qui a le droit d'utiliser le connecteur Claude, et quelles clientes il voit.
 *
 * Mêmes règles que le portail coach : un admin voit toutes les clientes, un coach
 * seulement celles dont le profil le désigne (coach_id / nutrition_id = un de ses
 * `team_member_ids`, jamais son user.id). Le rôle est relu à chaque appel : retirer
 * le rôle à quelqu'un coupe son connecteur immédiatement.
 */

export type Membre = { user: User; admin: boolean };

export async function membreAutorise(userId: string): Promise<Membre | null> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.getUserById(userId);
  const user = data?.user;
  if (error || !user) return null;

  const { data: profil } = await admin
    .from("user_profiles")
    .select("role")
    .eq("user_id", userId)
    .maybeSingle();

  // Le rôle vit à deux endroits (profil et compte) : « admin » à l'un des deux suffit
  const roles = [profil?.role, user.user_metadata?.role];
  const estAdmin = user.email === ADMIN_EMAIL || roles.includes("admin");
  if (estAdmin) return { user, admin: true };
  if (roles.includes("coach")) return { user, admin: false };
  return null;
}

/** Membre derrière l'en-tête `Authorization: Bearer …`, ou null */
export async function membreDepuisRequete(req: Request): Promise<Membre | null> {
  const entete = req.headers.get("authorization") ?? "";
  const jeton = entete.startsWith("Bearer ") ? entete.slice(7).trim() : null;
  const charge = verifier<{ uid: string }>("acces", jeton);
  if (!charge?.uid) return null;
  return membreAutorise(charge.uid);
}

export type ClienteVisible = { id: string; prenom: string; nom: string };

/** Clientes visibles par ce membre (comptes test exclus) */
export async function clientesVisibles(membre: Membre): Promise<ClienteVisible[]> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;

  const comptes = data.users.filter(
    (u) =>
      u.email !== ADMIN_EMAIL &&
      (u.user_metadata?.role ?? "cliente") === "cliente" &&
      !proprietaireDuTest(u),
  );
  if (!comptes.length) return [];

  const { data: profils } = await admin
    .from("user_profiles")
    .select("user_id, prenom, nom, coach_id, nutrition_id")
    .in("user_id", comptes.map((u) => u.id));
  const parId = new Map((profils ?? []).map((p) => [p.user_id as string, p]));

  const equipes = (membre.user.user_metadata?.team_member_ids as string[] | undefined) ?? [];

  return comptes
    .filter((u) => {
      if (membre.admin) return true;
      const p = parId.get(u.id);
      if (!p) return false;
      return (
        (p.coach_id !== null && equipes.includes(p.coach_id)) ||
        (p.nutrition_id !== null && equipes.includes(p.nutrition_id))
      );
    })
    .map((u) => {
      const p = parId.get(u.id);
      return {
        id: u.id,
        prenom: String(p?.prenom ?? "").trim(),
        nom: String(p?.nom ?? "").trim(),
      };
    });
}

/** Comparaison de noms sans accents, majuscules ni espaces doublés */
export function normaliser(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function nomComplet(c: ClienteVisible): string {
  return `${c.prenom} ${c.nom}`.replace(/\s+/g, " ").trim() || "Sans nom";
}

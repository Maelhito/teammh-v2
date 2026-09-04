import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "./supabase-server";
import { simulationCoach } from "./dev-identite";
import { ADMIN_EMAIL } from "./is-admin";

/**
 * L'utilisateur factice du mode développement. Par défaut il porte l'e-mail
 * admin : `npm run dev` se comporte exactement comme avant.
 *
 * Quand `.env.local` demande la simulation d'un coach (voir `dev-identite.ts`),
 * il devient un coach ordinaire — sans l'e-mail admin, donc soumis aux mêmes
 * refus que n'importe quel coach — et porte les `team_member_ids` du coach
 * choisi, ce qui restreint la liste des clientes aux siennes.
 */
function devUser() {
  const sim = simulationCoach();
  return {
    id: "dev-user-id",
    email: sim.actif ? "coach.simule@local" : ADMIN_EMAIL,
    user_metadata: {
      role: "coach",
      ...(sim.teamMemberIds.length ? { team_member_ids: sim.teamMemberIds } : {}),
    },
    app_metadata: {},
    aud: "authenticated",
    created_at: "",
  };
}

export async function checkCoachAccess() {
  if (process.env.NODE_ENV === "development") return devUser();

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const role = user.user_metadata?.role ?? "cliente";
  if (role !== "coach" && role !== "admin" && user.email !== "mael.ld@hotmail.fr") return null;
  return user;
}

/**
 * La bibliothèque partagée — programmes, séances, exercices, vidéos de groupe —
 * n'appartient à personne en particulier : tout le monde y puise. Un coach la
 * consulte et l'assigne, mais ne la modifie, ne la duplique ni ne la supprime.
 * Ses adaptations pour une cliente vivent dans la copie de cette cliente
 * (`client_programmes.grid_data`), jamais dans le modèle d'origine.
 *
 * Seuls les admins (dont mael.ld@hotmail.fr) y touchent.
 */
export function isCoachOnly(user: { user_metadata?: { role?: string }; email?: string }) {
  if (user.email === "mael.ld@hotmail.fr") return false;
  const role = user.user_metadata?.role ?? "cliente";
  return role === "coach";
}

/**
 * Refus prêt à renvoyer quand un coach tente une écriture sur la bibliothèque.
 * `action` complète la phrase : « Seul un admin peut <action>. »
 *
 * Renvoie null quand l'utilisateur a le droit — l'appel s'écrit donc :
 *   const refus = refusSiCoach(user, "modifier un programme");
 *   if (refus) return refus;
 */
export function refusSiCoach(
  user: { user_metadata?: { role?: string }; email?: string },
  action: string,
): NextResponse | null {
  if (!isCoachOnly(user)) return null;
  return NextResponse.json({ error: `Seul un admin peut ${action}.` }, { status: 403 });
}

import { NextResponse } from "next/server";
import { isAdminUser } from "@/lib/is-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getOffresMap } from "@/lib/offers/queries";
import { getFuseaux } from "@/lib/temps-serveur";
import { aujourdhuiDans, FUSEAU_PAR_DEFAUT } from "@/lib/temps";
import { calculerRappel } from "@/lib/mesures-rappel";
import { isMissingTableError } from "@/lib/questionnaire-missing-table";
import type { Mesure } from "@/lib/mesures";

export const dynamic = "force-dynamic";

/**
 * Admin TTL → Mesures : toutes les clientes TTL avec leurs mesures (historique
 * TTM compris, c'est la même table) et l'état de leur rappel des 14 jours,
 * calculé dans le fuseau de chaque cliente, comme sur son accueil.
 * Lecture seule.
 */
export async function GET() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!isAdminUser(user)) return NextResponse.json({ error: "Non autorisé" }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const { data: { users }, error: usersError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (usersError) return NextResponse.json({ error: usersError.message }, { status: 500 });

  const clientes = users.filter((u) => !isAdminUser(u));
  const offres = await getOffresMap(admin, clientes.map((u) => u.id));
  const ttl = clientes.filter((u) => offres[u.id]?.offre === "TTL");
  const ids = ttl.length ? ttl.map((u) => u.id) : ["00000000-0000-0000-0000-000000000000"];

  const [profils, mesuresRes, fuseaux] = await Promise.all([
    admin.from("user_profiles").select("user_id, prenom, nom").in("user_id", ids),
    admin.from("mesures").select("*").in("user_id", ids).order("date", { ascending: true }),
    getFuseaux(ttl.map((u) => u.id)),
  ]);
  if (mesuresRes.error && !isMissingTableError(mesuresRes.error)) {
    return NextResponse.json({ error: mesuresRes.error.message }, { status: 500 });
  }

  const profilDe = new Map((profils.data ?? []).map((p) => [p.user_id, p]));
  const mesuresDe = new Map<string, Mesure[]>();
  for (const m of (mesuresRes.data ?? []) as (Mesure & { user_id: string })[]) {
    const liste = mesuresDe.get(m.user_id) ?? [];
    liste.push(m);
    mesuresDe.set(m.user_id, liste);
  }

  const resultat = ttl.map((u) => {
    const mesures = mesuresDe.get(u.id) ?? [];
    const aujourdhui = aujourdhuiDans(fuseaux.get(u.id) ?? FUSEAU_PAR_DEFAUT);
    const derniere = mesures.length ? mesures[mesures.length - 1].date : null;
    return {
      id: u.id,
      email: u.email ?? "",
      prenom: profilDe.get(u.id)?.prenom ?? null,
      nom: profilDe.get(u.id)?.nom ?? null,
      mesures,
      rappel: calculerRappel(derniere, aujourdhui),
    };
  });

  return NextResponse.json({ clientes: resultat });
}

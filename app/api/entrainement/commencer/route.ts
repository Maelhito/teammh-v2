import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { lireSeancesCommencees } from "@/lib/programme-planning";

/**
 * La cliente démarre une séance (bouton « Démarrer », ou lecture d'une vidéo).
 *
 * Avant, l'app n'apprenait l'existence d'une séance qu'au « ✓ Terminer la
 * séance » final. Une cliente qui s'entraînait puis quittait sans appuyer
 * dessus (app fermée au dernier bloc, retour arrière…) restait invisible : le
 * coach ne voyait rien, et elle non plus n'avait aucune trace. Le démarrage est
 * désormais noté dans `grid_data.seances_commencees` ; la fiche coach l'affiche
 * et l'app de la cliente lui propose de valider la séance.
 *
 * Ce n'est PAS une validation : la série, les compteurs et la clôture du
 * programme ne bougent pas.
 */
export async function POST(req: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const { assignmentId, gridKey } = await req.json().catch(() => ({}));
  if (typeof assignmentId !== "string" || typeof gridKey !== "string" || !gridKey) {
    return NextResponse.json({ error: "assignmentId et gridKey requis" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  const { data: assignment } = await admin
    .from("client_programmes")
    .select("id, grid_data")
    .eq("id", assignmentId)
    .eq("user_id", session.user.id)
    .maybeSingle();
  if (!assignment) return NextResponse.json({ error: "Programme introuvable" }, { status: 404 });

  let gridData: Record<string, unknown> = {};
  try {
    if (assignment.grid_data?.startsWith("{")) gridData = JSON.parse(assignment.grid_data);
  } catch {}

  const terminees = Array.isArray(gridData.seances_terminees) ? (gridData.seances_terminees as string[]) : [];
  // Déjà validée : rien à noter.
  if (terminees.includes(gridKey)) return NextResponse.json({ success: true });

  const commencees = lireSeancesCommencees(gridData.seances_commencees);
  commencees[gridKey] = new Date().toISOString();
  gridData.seances_commencees = commencees;

  const { error } = await admin
    .from("client_programmes")
    .update({ grid_data: JSON.stringify(gridData) })
    .eq("id", assignmentId)
    .eq("user_id", session.user.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}

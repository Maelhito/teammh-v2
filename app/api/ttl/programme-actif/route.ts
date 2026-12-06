import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";

/**
 * Démarrer un programme "à la carte" : c'est celui-là qui s'affichera ensuite
 * dans les semaines de la cliente, à la place du programme du mois.
 */
export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const { programmeId } = await request.json();
  if (!programmeId || typeof programmeId !== "string") {
    return NextResponse.json({ error: "programmeId requis" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();

  const { data: programme } = await admin
    .from("ttl_programmes")
    .select("id")
    .eq("id", programmeId)
    .maybeSingle();
  if (!programme) return NextResponse.json({ error: "Programme introuvable" }, { status: 404 });

  const { error } = await admin
    .from("ttl_programme_actif")
    .upsert({ user_id: user.id, programme_id: programmeId, started_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}

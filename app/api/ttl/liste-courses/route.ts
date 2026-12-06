import { NextRequest, NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getIngredientsRecettes } from "@/lib/ttl";
import { PERSONNES_MAX, construireListe } from "@/lib/liste-courses";
import type { BatchCooking } from "@/lib/batch-cooking";

export const dynamic = "force-dynamic";

async function utilisatrice() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return user;
}

/** La liste de courses de sa semaine de batch cooking, et les articles déjà cochés. */
export async function GET() {
  const user = await utilisatrice();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const { data, error } = await createSupabaseAdminClient()
    .from("ttl_batch_cooking")
    .select("modele, creneaux, semaine, courses_cochees, courses_personnes")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) return NextResponse.json({ error: "Ta liste de courses n'a pas pu être chargée, réessaie." }, { status: 500 });
  if (!data) return NextResponse.json({ articles: [], cochees: [], nbRecettes: 0, personnes: 1, sansIngredients: [] });

  const batch = data as BatchCooking & { courses_cochees: string[] | null; courses_personnes: number | null };
  const ids = [...new Set(Object.values(batch.semaine ?? {}).flatMap((menu) => Object.values(menu ?? {}) as string[]))];
  const recettes = await getIngredientsRecettes(ids);
  return NextResponse.json({
    articles: construireListe(batch, recettes),
    cochees: Array.isArray(batch.courses_cochees) ? batch.courses_cochees : [],
    nbRecettes: ids.length,
    personnes: batch.courses_personnes ?? 1,
    // Recettes ajoutées par photo seule, sans le PDF du plan : leurs ingrédients sont inconnus.
    sansIngredients: recettes.filter((r) => !r.ingredients?.length).map((r) => r.titre),
  });
}

/** Les articles cochés (déjà dans le caddie) et/ou le nombre de personnes. */
export async function POST(request: NextRequest) {
  const user = await utilisatrice();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const body = await request.json().catch(() => ({}));
  const maj: { courses_cochees?: string[]; courses_personnes?: number } = {};
  if (body?.cochees !== undefined) {
    const cochees = body.cochees;
    if (!Array.isArray(cochees) || cochees.length > 500 || cochees.some((c: unknown) => typeof c !== "string" || c.length > 120)) {
      return NextResponse.json({ error: "Liste illisible, réessaie." }, { status: 400 });
    }
    maj.courses_cochees = [...new Set(cochees as string[])];
  }
  if (body?.personnes !== undefined) {
    const n = Number(body.personnes);
    if (!Number.isInteger(n) || n < 1 || n > PERSONNES_MAX) return NextResponse.json({ error: "Nombre de personnes invalide." }, { status: 400 });
    maj.courses_personnes = n;
  }
  if (!Object.keys(maj).length) return NextResponse.json({ error: "Rien à enregistrer." }, { status: 400 });
  const { error } = await createSupabaseAdminClient()
    .from("ttl_batch_cooking")
    .update(maj)
    .eq("user_id", user.id);
  if (error) return NextResponse.json({ error: "Ta case n'a pas été enregistrée, réessaie." }, { status: 500 });
  return NextResponse.json({ success: true });
}

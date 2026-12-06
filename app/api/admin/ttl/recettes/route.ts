import { isAdminUser } from "@/lib/is-admin";
import type { Ingredient } from "@/lib/ingredients-pdf";
import { NextRequest, NextResponse, after } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { sendPushToAllTtl } from "@/lib/push";
import { caloriesCommunes, categorieAvecGout, cleRecette, lireRecette, TTL_RECETTE_CATEGORIE_LABELS, TTL_RECETTE_GOUT_LABELS } from "@/lib/ttl";
import type { TtlRecetteCategorie, TtlRecetteGout } from "@/lib/ttl";
import { supprimerFichiers } from "@/lib/ttl-stockage";

const COLONNES = "id, titre, photo_url, miniature_url, categorie, categories, gout, calories, created_at";

async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return isAdminUser(user) ? user : null;
}

/** Vérifie la combinaison catégories / goût / calories, ou renvoie un message d'erreur. */
function classement(body: { categories?: unknown; gout?: unknown; calories?: unknown }):
  { categorie: TtlRecetteCategorie; categories: TtlRecetteCategorie[]; gout: TtlRecetteGout | null; calories: number } | string {
  const demandees: unknown[] = Array.isArray(body.categories) ? body.categories : [];
  const toutes = Object.keys(TTL_RECETTE_CATEGORIE_LABELS) as TtlRecetteCategorie[];
  const categories = toutes.filter((c) => demandees.includes(c));
  if (categories.length === 0 || demandees.some((d) => !toutes.includes(d as TtlRecetteCategorie))) return "Catégorie invalide";
  const calories = Number(body.calories);
  if (!caloriesCommunes(categories).includes(calories)) return "Tranche de calories invalide pour ces catégories";
  // L'ancienne colonne `categorie` reste remplie avec la première, pour rester cohérente.
  const rang = { categorie: categories[0], categories, calories };
  if (!categories.some(categorieAvecGout)) return { ...rang, gout: null };
  const gout = body.gout as TtlRecetteGout;
  if (!(gout in TTL_RECETTE_GOUT_LABELS)) return "Précise sucré ou salé";
  return { ...rang, gout };
}

export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Non autorisé" }, { status: 403 });

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ttl_recettes")
    .select(COLONNES)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ recettes: (data ?? []).map(lireRecette) });
}

/** Ajoute une ou plusieurs fiches photo, chacune avec son propre rangement. */
/** Ingrédients envoyés par l'import PDF : on ne garde que des lignes bien formées. */
function ingredientsPropres(brut: unknown): Ingredient[] | null {
  if (!Array.isArray(brut)) return null;
  const propres = brut.slice(0, 40).flatMap((i): Ingredient[] => {
    const v = i as Partial<Ingredient> | null;
    if (!v || typeof v.nom !== "string" || !v.nom.trim()) return [];
    const quantite = typeof v.quantite === "number" && Number.isFinite(v.quantite) && v.quantite > 0 ? v.quantite : null;
    const unite = v.unite === "g" || v.unite === "ml" || v.unite === "u" ? v.unite : null;
    return [{ nom: v.nom.trim().slice(0, 80), quantite: quantite && unite ? quantite : null, unite: quantite ? unite : null, texte: typeof v.texte === "string" ? v.texte.slice(0, 40) : "" }];
  });
  return propres.length ? propres : null;
}

export async function POST(request: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Non autorisé" }, { status: 403 });

  const body = await request.json();
  const fiches: Record<string, unknown>[] = Array.isArray(body.recettes) ? body.recettes.slice(0, 100) : [];
  if (fiches.length === 0) return NextResponse.json({ error: "Au moins une photo est requise" }, { status: 400 });

  const lignes = [];
  for (const f of fiches) {
    if (!f?.photo_url) return NextResponse.json({ error: "Photo manquante" }, { status: 400 });
    const rang = classement(f);
    if (typeof rang === "string") return NextResponse.json({ error: `${f.titre ?? "Recette"} : ${rang}` }, { status: 400 });
    lignes.push({
      titre: String(f.titre || "Recette").slice(0, 200),
      photo_url: String(f.photo_url).slice(0, 500),
      miniature_url: f.miniature_url ? String(f.miniature_url).slice(0, 500) : null,
      ingredients_liste: ingredientsPropres(f.ingredients),
      ...rang,
    });
  }

  const admin = createSupabaseAdminClient();

  // Dernier rempart contre les doublons : une même recette (même nom, même tranche de
  // calories) n'entre qu'une fois, même si l'admin la renvoie. Pour la proposer à un autre
  // moment, on lui coche une catégorie de plus.
  const { data: existantes } = await admin.from("ttl_recettes").select("titre, calories");
  const deja = new Set((existantes ?? []).map((r) => `${cleRecette(r.titre)}|${r.calories}`));
  const aInserer = lignes.filter((l) => {
    const cle = `${cleRecette(l.titre)}|${l.calories}`;
    if (deja.has(cle)) return false;
    deja.add(cle);
    return true;
  });
  const ignorees = lignes.length - aInserer.length;
  if (aInserer.length === 0) {
    return NextResponse.json({ recettes: [], ignorees, message: "Ces recettes sont déjà dans l'app" });
  }

  const { data, error } = await admin.from("ttl_recettes").insert(aInserer).select(COLONNES);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (body.notifier) {
    const nb = data.length;
    after(() => sendPushToAllTtl({
      title: nb > 1 ? `🥗 ${nb} nouvelles recettes !` : "🥗 Nouvelle recette disponible !",
      body: nb > 1 ? "De nouvelles recettes t'attendent dans ton onglet Alimentation." : `${data[0].titre} vient d'être ajoutée à ton onglet Alimentation.`,
      url: "/ttl/alimentation",
    }));
  }

  return NextResponse.json({ recettes: data.map(lireRecette), ignorees });
}

/** Change le rangement d'une fiche (catégories, sucré / salé, calories). */
export async function PATCH(request: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Non autorisé" }, { status: 403 });

  const body = await request.json();
  if (!body.id) return NextResponse.json({ error: "id requis" }, { status: 400 });
  const rang = classement(body);
  if (typeof rang === "string") return NextResponse.json({ error: rang }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.from("ttl_recettes").update(rang).eq("id", body.id).select(COLONNES).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ recette: lireRecette(data) });
}

export async function DELETE(request: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Non autorisé" }, { status: 403 });

  const { id } = await request.json();
  if (!id) return NextResponse.json({ error: "id requis" }, { status: 400 });

  const admin = createSupabaseAdminClient();
  const { data: recette, error } = await admin.from("ttl_recettes").delete().eq("id", id).select("photo_url, miniature_url").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (recette) after(() => supprimerFichiers([recette.photo_url, recette.miniature_url]));

  return NextResponse.json({ success: true });
}

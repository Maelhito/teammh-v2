/**
 * 🎄 Bingo de décembre — API de la cliente (éphémère, voir lib/bingo-decembre.ts).
 *
 * La personne est TOUJOURS celle de la session : aucun identifiant n'est lu
 * dans la requête, donc impossible de lire ou de cocher la grille d'une autre.
 */

import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { getFuseau } from "@/lib/temps-serveur";
import { bingoOuvert, calculerBingo, estIndexValide } from "@/lib/bingo-decembre";
import { basculerCaseBingo, lireCasesBingo, tableBingoAbsente } from "@/lib/bingo-decembre-serveur";

export const dynamic = "force-dynamic";

async function personneConnectee(): Promise<{ id: string } | null> {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) return user;
  // Localhost uniquement : sans connexion, le mode aperçu permet de jouer sur la
  // grille de la cliente affichée. Jamais actif en production.
  if (process.env.NODE_ENV === "development") {
    const apercu = (await cookies()).get("preview_user_id")?.value;
    if (apercu) return { id: apercu };
  }
  return null;
}

// GET — ma grille
export async function GET() {
  const user = await personneConnectee();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  if (!bingoOuvert(await getFuseau(user.id))) {
    return NextResponse.json({ ouvert: false }, { status: 410 });
  }

  try {
    const cases = await lireCasesBingo(createSupabaseAdminClient(), user.id);
    return NextResponse.json({ ouvert: true, etat: calculerBingo(cases) });
  } catch (e) {
    if (tableBingoAbsente(e)) return NextResponse.json({ error: "Bingo pas encore installé" }, { status: 503 });
    return NextResponse.json({ error: "Erreur de lecture" }, { status: 500 });
  }
}

// POST — cocher / décocher une case de MA grille : { case: 0..24, cochee: boolean }
export async function POST(req: NextRequest) {
  const user = await personneConnectee();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  if (!bingoOuvert(await getFuseau(user.id))) {
    return NextResponse.json({ error: "Le bingo de décembre est terminé" }, { status: 410 });
  }

  const corps = await req.json().catch(() => null);
  const index = corps?.case;
  const cochee = corps?.cochee;
  if (!estIndexValide(index) || typeof cochee !== "boolean") {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  const admin = createSupabaseAdminClient();
  try {
    await basculerCaseBingo(admin, user.id, index, cochee);
    const cases = await lireCasesBingo(admin, user.id);
    return NextResponse.json({ ouvert: true, etat: calculerBingo(cases) });
  } catch (e) {
    if (tableBingoAbsente(e)) return NextResponse.json({ error: "Bingo pas encore installé" }, { status: 503 });
    return NextResponse.json({ error: "Erreur d'enregistrement" }, { status: 500 });
  }
}

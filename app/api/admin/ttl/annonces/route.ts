import { isAdminUser } from "@/lib/is-admin";
import { NextRequest, NextResponse, after } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { clientesTtlActives, sendPushToAllTtl } from "@/lib/push";
import { getAnnonceEnCours } from "@/lib/ttl-annonces-serveur";
import { TTL_ANNONCE_DUREES, TTL_ANNONCE_MESSAGE_MAX, TTL_ANNONCE_TYPES, type TtlAnnonceType } from "@/lib/ttl-annonces";

async function requireAdmin() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  return isAdminUser(user) ? user : null;
}

/** L'annonce en cours, et combien de clientes la verront / recevront la notification. */
export async function GET() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Non autorisé" }, { status: 403 });

  const [annonce, ids] = await Promise.all([getAnnonceEnCours(), clientesTtlActives()]);
  const admin = createSupabaseAdminClient();
  const { data: subs } = ids.length
    ? await admin.from("push_subscriptions").select("user_id").in("user_id", ids)
    : { data: [] };
  return NextResponse.json({
    annonce,
    nbClientes: ids.length,
    nbPush: new Set((subs ?? []).map((s) => s.user_id)).size,
  });
}

/** Publie le bandeau (il remplace le précédent) et, si demandé, envoie la notification. */
export async function POST(request: NextRequest) {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Non autorisé" }, { status: 403 });

  const body = await request.json();
  const type = body.type as TtlAnnonceType;
  if (!Object.hasOwn(TTL_ANNONCE_TYPES, type)) return NextResponse.json({ error: "Type d'annonce invalide" }, { status: 400 });
  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > TTL_ANNONCE_MESSAGE_MAX) {
    return NextResponse.json({ error: `Le message doit faire entre 1 et ${TTL_ANNONCE_MESSAGE_MAX} caractères` }, { status: 400 });
  }
  if (!(TTL_ANNONCE_DUREES as readonly number[]).includes(body.jours)) {
    return NextResponse.json({ error: "Durée invalide" }, { status: 400 });
  }
  const push = body.push === true;

  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("ttl_annonces")
    .insert({ type, message, push, fin_at: new Date(Date.now() + body.jours * 86400000).toISOString() })
    .select("id, type, message, push, created_at, fin_at")
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (push) {
    const { emoji, href } = TTL_ANNONCE_TYPES[type];
    after(() => sendPushToAllTtl({ title: "Time To Live", body: `${emoji} ${message}`, url: href }));
  }
  return NextResponse.json({ annonce: data });
}

/** Retire le bandeau tout de suite : toutes les annonces en cours, sinon la précédente réapparaîtrait. */
export async function DELETE() {
  if (!(await requireAdmin())) return NextResponse.json({ error: "Non autorisé" }, { status: 403 });

  const maintenant = new Date().toISOString();
  const admin = createSupabaseAdminClient();
  const { error } = await admin.from("ttl_annonces").update({ fin_at: maintenant }).gt("fin_at", maintenant);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

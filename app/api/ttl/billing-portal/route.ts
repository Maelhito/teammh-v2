import { NextRequest, NextResponse } from "next/server";
import { estCoque } from "@/lib/coque";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { chercherDansLesComptes, getStripe } from "@/lib/stripe";
import { getTtlSubscription } from "@/lib/ttl";

export async function POST(request: NextRequest) {
  // Aucun paiement depuis l'app des stores (voir lib/coque.ts).
  if (estCoque(request.headers.get("user-agent"))) {
    return NextResponse.json({ error: "Indisponible dans l'application." }, { status: 403 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Non autorisé" }, { status: 401 });

  const sub = await getTtlSubscription(user.id);
  if (!sub?.stripe_customer_id) return NextResponse.json({ error: "Aucun abonnement trouvé" }, { status: 404 });

  const origin = request.nextUrl.origin;

  try {
    // Le portail du compte où vit SON abonnement (Hong Kong ou l'ancien compte français).
    const subId = sub.stripe_subscription_id;
    const trouve = subId ? await chercherDansLesComptes((s) => s.subscriptions.retrieve(subId)) : null;
    const stripe = trouve?.stripe ?? getStripe();
    if (!stripe) return NextResponse.json({ error: "Paiement non configuré" }, { status: 500 });

    const session = await stripe.billingPortal.sessions.create({
      customer: sub.stripe_customer_id,
      return_url: `${origin}/ttl/profil`,
    });
    return NextResponse.json({ url: session.url });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Erreur Stripe" }, { status: 500 });
  }
}

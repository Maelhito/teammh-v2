import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextRequest, NextResponse } from "next/server";
import { estCoque } from "@/lib/coque";

const ADMIN_EMAIL = "mael.ld@hotmail.fr";

// Temps maximal accordé à Supabase par appel. Vercel coupe le middleware à 25 s
// et affiche « 504 délai d'invocation du middleware » : c'est arrivé le
// 1er décembre 2026 (9h–9h37 à Nouméa), Supabase ne répondait plus et toutes
// les clientes tombaient sur cette page. Au-delà de ce délai, on laisse passer
// plutôt que de bloquer l'app entière.
const DELAI_SUPABASE_MS = 4000;
// La vérification de session, renouvellement compris (Supabase y réessaie seul
// pendant 30 s si son serveur ne répond pas), ne doit jamais dépasser ceci.
const DELAI_SESSION_MS = 8000;

function fetchAvecDelai(input: RequestInfo | URL, init?: RequestInit) {
  const controleur = new AbortController();
  const minuteur = setTimeout(() => controleur.abort(), DELAI_SUPABASE_MS);
  init?.signal?.addEventListener("abort", () => controleur.abort());
  return fetch(input, { ...init, signal: controleur.signal }).finally(() => clearTimeout(minuteur));
}

/** Résout `null` si la promesse n'a pas abouti dans le délai. */
function avantDelai<T>(promesse: Promise<T>, ms: number): Promise<T | null> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<null>((resolve) => {
    minuteur = setTimeout(() => resolve(null), ms);
  });
  return Promise.race([promesse.catch(() => null), delai]).finally(() => clearTimeout(minuteur));
}

// Routes accessibles sans session — vérifiées en premier, sans appel réseau
const PUBLIC_PATHS = ["/login", "/auth/confirm", "/auth/set-password", "/acces-suspendu", "/inscription", "/ttl/bienvenue", "/confidentialite", "/cgu"];

// Routes protégées pour les clientes (vérification statut)
const CLIENT_PROTECTED = ["/dashboard", "/profil", "/modules", "/calendrier", "/mesures"];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // App des stores (voir lib/coque.ts) : ni pages de vente, ni espace équipe.
  if (estCoque(request.headers.get("user-agent"))) {
    const vers =
      pathname.startsWith("/vente-ttl") || pathname.startsWith("/inscription-ttl") ? "/login"
      : pathname.startsWith("/admin") || pathname.startsWith("/coach") ? "/espace-equipe"
      : null;
    if (vers) {
      const url = request.nextUrl.clone();
      url.pathname = vers;
      url.search = "";
      return NextResponse.redirect(url);
    }
  }

  // Admin embed : /coach/* → /admin/coach/* si cookie admin_mode présent
  // (fonctionne en dev et prod, sans appel Supabase)
  if (
    pathname.startsWith("/coach") &&
    !pathname.startsWith("/coach/layout") &&
    request.cookies.get("admin_mode")?.value === "1"
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/admin" + pathname;
    return NextResponse.redirect(url);
  }

  const isDev = process.env.NODE_ENV === "development";

  if (PUBLIC_PATHS.some((p) => pathname.startsWith(p))) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });
  // Cookies de session renouvelés par Supabase, avec leurs options (durée de
  // vie, chemin…). Ils doivent repartir tels quels sur une redirection.
  let cookiesRenouveles: { name: string; value: string; options: CookieOptions }[] = [];

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: fetchAvecDelai },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesRenouveles = cookiesToSet;
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  // getClaims vérifie la signature du jeton sur place (clé publique gardée en
  // mémoire) : pas d'aller-retour vers Supabase à chaque page, contrairement à
  // getUser. Supabase n'est appelé que pour renouveler un jeton expiré.
  const resultatSession = await avantDelai(supabase.auth.getClaims(), DELAI_SESSION_MS);

  // Supabase injoignable ou trop lent : on ne sait pas qui est connecté, mais
  // ce n'est pas une raison pour renvoyer la cliente vers la connexion ni pour
  // bloquer. La page s'affiche, avec ses propres contrôles d'accès.
  if (!resultatSession || (resultatSession.error && isAuthRetryableFetchError(resultatSession.error))) {
    return NextResponse.next({ request });
  }

  const claims = resultatSession.data?.claims;
  const user = claims?.sub
    ? {
        id: claims.sub,
        email: claims.email as string | undefined,
        user_metadata: (claims.user_metadata ?? {}) as { role?: string },
      }
    : null;
  const isAdmin = user?.email === ADMIN_EMAIL;

  function redirect(to: string) {
    const url = request.nextUrl.clone();
    url.pathname = to;
    const r = NextResponse.redirect(url);
    // Recopier AVEC les options. Sans elles, les cookies de session perdaient
    // leur durée de vie et devenaient des cookies « de navigation », effacés à
    // la fermeture de l'app. Les clientes TTL passaient par là à chaque
    // ouverture (l'app démarre sur /dashboard → redirigée vers /ttl) : dès que
    // le jeton était renouvelé à ce moment-là, la session sautait à la
    // fermeture suivante, et il fallait remettre email et mot de passe.
    cookiesRenouveles.forEach(({ name, value, options }) => r.cookies.set(name, value, options));
    return r;
  }

  // Non connecté → /login (en dev, on laisse naviguer sans session pour tester les pages)
  const PROTECTED = ["/dashboard", "/admin", "/profil", "/modules", "/calendrier", "/mesures", "/entrainement", "/coach", "/ttl"];
  if (!isDev && !user && PROTECTED.some((p) => pathname.startsWith(p))) {
    return redirect("/login");
  }

  if (!user) return response;

  // Rôle lu depuis la DB à chaque requête → changement immédiat sans reconnexion
  // /entrainement est une page cliente : sans elle ici, une cliente suspendue ou
  // révoquée gardait la séance du jour accessible.
  const NEEDS_ROLE = ["/dashboard", "/admin", "/coach", "/profil", "/modules", "/calendrier", "/mesures", "/entrainement", "/ttl"];
  let role = "cliente";
  if (!isAdmin && NEEDS_ROLE.some((p) => pathname.startsWith(p))) {
    try {
      const profileRes = await fetchAvecDelai(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/user_profiles?user_id=eq.${user.id}&select=statut,role,acces_app`,
        {
          headers: {
            apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
            Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY!}`,
          },
        }
      );
      const [profile] = await profileRes.json().catch(() => [null]);
      role = profile?.role ?? user.user_metadata?.role ?? "cliente";
      // Le rôle vit à deux endroits (profil et compte). Si l'un des deux dit
      // « admin », c'est un admin : sinon un admin dont le profil était resté
      // sur « coach » était traité en coach ici et en admin ailleurs.
      if (user.user_metadata?.role === "admin") role = "admin";

      // Statut suspendu
      const statut = profile?.statut ?? "active";
      if (!isDev && (statut === "pause" || statut === "terminee")) return redirect("/acces-suspendu");

      // Accès révoqué depuis l'admin (bascule « accès à l'app »).
      // Ne s'applique qu'aux clientes : un coach ou un admin n'a pas forcément
      // ce drapeau à true dans son profil, et le verrouiller l'enfermerait dehors.
      // Absent = accès autorisé, comme le fait déjà l'API admin.
      if (!isDev && role === "cliente" && profile?.acces_app === false) {
        return redirect("/acces-suspendu");
      }
    } catch {
      role = user.user_metadata?.role ?? "cliente";
    }
  }

  const isCoach = role === "coach";
  const isRoleAdmin = role === "admin";

  // Aperçu « voir comme cliente ». Le cookie compte autant que le paramètre :
  // sans lui, le coach était renvoyé sur /coach dès la première page de
  // l'aperçu, puis à chaque retour sur l'accueil depuis la barre du bas.
  // Le cookie n'est posé que par la route coach, après vérification des droits.
  const isPreview =
    request.nextUrl.searchParams.get("preview") === "1" ||
    !!request.cookies.get("preview_user_id")?.value;

  // Redirection post-login selon rôle (désactivée en dev pour ne pas gêner les tests coach/admin)
  if (!isDev && pathname.startsWith("/dashboard") && !isPreview) {
    if (isAdmin || isRoleAdmin) return redirect("/admin");
    if (isCoach) return redirect("/coach");
  }

  // Aiguillage cliente selon l'offre (TTL ↔ TTM) — actif en dev ET en prod dès qu'une
  // session existe, pour ne jamais confondre les deux interfaces.
  if (!isAdmin && !isCoach && !isRoleAdmin && !isPreview && (pathname.startsWith("/dashboard") || pathname.startsWith("/ttl"))) {
    try {
      const offreRes = await fetchAvecDelai(
        `${process.env.NEXT_PUBLIC_SUPABASE_URL}/rest/v1/offres_clientes?user_id=eq.${user.id}&select=offre`,
        {
          headers: {
            apikey: process.env.SUPABASE_SERVICE_ROLE_KEY!,
            Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY!}`,
          },
        }
      );
      const [offreRow] = await offreRes.json().catch(() => [null]);
      const offre = offreRow?.offre ?? "TTM";
      if (pathname.startsWith("/dashboard") && offre === "TTL") return redirect("/ttl");
      if (pathname.startsWith("/ttl") && offre !== "TTL") return redirect("/dashboard");
    } catch {}
  }

  if (!isDev) {
    // Protection /coach → uniquement coach ou admin
    if (pathname.startsWith("/coach")) {
      if (!isCoach && !isAdmin && !isRoleAdmin) return redirect("/dashboard");
    }

    // Protection /admin → uniquement admin
    if (pathname.startsWith("/admin") && !isAdmin && !isRoleAdmin) return redirect("/dashboard");
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons|manifest.json|sw.js).*)",
  ],
};

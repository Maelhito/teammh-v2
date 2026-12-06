import { NextRequest, NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import {
  clientesVisibles,
  membreDepuisRequete,
  nomComplet,
  normaliser,
  type ClienteVisible,
  type Membre,
} from "@/lib/mcp/acces";
import { origine } from "@/lib/mcp/jetons";
import { URI_VUE_COURBES, VUE_COURBES_HTML } from "@/lib/mcp/vue-courbes";

/**
 * Serveur MCP du connecteur Claude — LECTURE SEULE.
 *
 * Julie (ou tout admin/coach) l'ajoute dans son app Claude comme connecteur
 * personnalisé : https://teammj-v2.vercel.app/api/mcp
 * La connexion passe par l'OAuth de `app/api/mcp/oauth/*` ; chaque appel porte
 * un jeton d'accès signé, et le rôle est revérifié à chaque fois.
 *
 * Transport « Streamable HTTP » sans session : une requête JSON-RPC, une réponse
 * JSON. Aucun outil n'écrit dans la base.
 */

export const dynamic = "force-dynamic";

const VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26"];

const OUTILS = [
  {
    name: "lister_clientes",
    title: "Lister les clientes",
    description:
      "Liste les clientes TeamMJ visibles par la personne connectée, avec leur nombre de prises de mesures, " +
      "la date de la première et de la dernière, et l'évolution du poids depuis le départ. " +
      "À utiliser pour retrouver le nom exact d'une cliente ou repérer qui progresse / stagne / ne saisit plus.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false },
  },
  {
    name: "afficher_courbes",
    title: "Afficher les courbes de mesures",
    description:
      "Affiche les courbes de poids et de tour de taille d'une cliente, avec exactement le même visuel que la " +
      "fiche cliente de l'app TeamMJ, et renvoie toutes ses mesures (date, poids, tours de taille, hanches, poitrine). " +
      "Le paramètre `cliente` accepte un prénom, un nom ou les deux, sans souci d'accents ni de majuscules.",
    inputSchema: {
      type: "object",
      properties: {
        cliente: { type: "string", description: "Prénom et/ou nom de la cliente, par exemple « Karin Pfau »" },
      },
      required: ["cliente"],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: true, openWorldHint: false },
    _meta: { ui: { resourceUri: URI_VUE_COURBES } },
  },
];

type Mesure = {
  date: string;
  poids: number | null;
  tour_taille: number | null;
  tour_hanches: number | null;
  tour_poitrine: number | null;
};

const arrondi = (n: number) => Math.round(n * 10) / 10;

function evolutionPoids(mesures: Mesure[]): number | null {
  const p = mesures.filter((m) => m.poids != null);
  return p.length > 1 ? arrondi(Number(p[p.length - 1].poids) - Number(p[0].poids)) : null;
}

async function mesuresDe(ids: string[]): Promise<Map<string, Mesure[]>> {
  const parCliente = new Map<string, Mesure[]>();
  if (!ids.length) return parCliente;
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("mesures")
    .select("user_id, date, poids, tour_taille, tour_hanches, tour_poitrine")
    .in("user_id", ids)
    .order("date", { ascending: true });
  if (error) throw error;
  for (const { user_id, ...m } of data ?? []) {
    const liste = parCliente.get(user_id) ?? [];
    liste.push(m as Mesure);
    parCliente.set(user_id, liste);
  }
  return parCliente;
}

const texte = (t: string, extra: Record<string, unknown> = {}) => ({ content: [{ type: "text", text: t }], ...extra });

async function listerClientes(membre: Membre) {
  const clientes = await clientesVisibles(membre);
  const mesures = await mesuresDe(clientes.map((c) => c.id));
  const lignes = clientes
    .map((c) => {
      const ms = mesures.get(c.id) ?? [];
      return {
        nom: nomComplet(c),
        prises: ms.length,
        premiere: ms[0]?.date ?? null,
        derniere: ms[ms.length - 1]?.date ?? null,
        evolution_poids_kg: evolutionPoids(ms),
      };
    })
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"));

  const avec = lignes.filter((l) => l.prises > 0);
  const sans = lignes.filter((l) => l.prises === 0);
  const t =
    `${lignes.length} clientes, dont ${avec.length} avec des mesures.\n\n` +
    avec
      .map(
        (l) =>
          `- ${l.nom} : ${l.prises} prise(s), du ${l.premiere} au ${l.derniere}` +
          (l.evolution_poids_kg != null ? `, poids ${l.evolution_poids_kg > 0 ? "+" : ""}${l.evolution_poids_kg} kg` : ""),
      )
      .join("\n") +
    (sans.length ? `\n\nSans aucune mesure : ${sans.map((l) => l.nom).join(", ")}.` : "");
  return texte(t, { structuredContent: { clientes: lignes } });
}

function trouver(clientes: ClienteVisible[], recherche: string): ClienteVisible[] {
  const q = normaliser(recherche);
  if (!q) return [];
  const exactes = clientes.filter((c) => normaliser(nomComplet(c)) === q);
  if (exactes.length) return exactes;
  const mots = q.split(" ");
  return clientes.filter((c) => {
    const n = normaliser(nomComplet(c));
    return mots.every((m) => n.includes(m));
  });
}

async function afficherCourbes(membre: Membre, recherche: unknown) {
  if (typeof recherche !== "string" || !recherche.trim()) {
    return texte("Indique le nom de la cliente.", { isError: true });
  }
  const clientes = await clientesVisibles(membre);
  const trouvees = trouver(clientes, recherche);
  if (!trouvees.length) {
    return texte(`Aucune cliente ne correspond à « ${recherche} ». Utilise lister_clientes pour voir les noms.`, { isError: true });
  }
  if (trouvees.length > 1) {
    return texte(
      `Plusieurs clientes correspondent à « ${recherche} » : ${trouvees.map(nomComplet).join(", ")}. Précise laquelle.`,
      { isError: true },
    );
  }

  const cliente = trouvees[0];
  const mesures = (await mesuresDe([cliente.id])).get(cliente.id) ?? [];
  const nom = nomComplet(cliente);
  if (!mesures.length) {
    return texte(`${nom} n'a encore saisi aucune mesure.`, { structuredContent: { nom, mesures: [] } });
  }

  const evo = evolutionPoids(mesures);
  const tableau = mesures
    .map((m) =>
      [
        m.date,
        m.poids != null ? `poids ${m.poids} kg` : null,
        m.tour_taille != null ? `taille ${m.tour_taille} cm` : null,
        m.tour_hanches != null ? `hanches ${m.tour_hanches} cm` : null,
        m.tour_poitrine != null ? `poitrine ${m.tour_poitrine} cm` : null,
      ]
        .filter(Boolean)
        .join(", "),
    )
    .join("\n");
  const t =
    `Courbes de ${nom} affichées (${mesures.length} prises de mesures` +
    (evo != null ? `, poids ${evo > 0 ? "+" : ""}${evo} kg depuis le départ` : "") +
    `).\n\nMesures :\n${tableau}`;
  return texte(t, { structuredContent: { nom, mesures } });
}

type Rpc = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> };

const ok = (id: Rpc["id"], result: unknown) => ({ jsonrpc: "2.0", id, result });
const ko = (id: Rpc["id"], code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function traiter(msg: Rpc, membre: Membre) {
  const { id, method, params } = msg;
  switch (method) {
    case "initialize": {
      const demandee = String(params?.protocolVersion ?? "");
      return ok(id, {
        protocolVersion: VERSIONS.includes(demandee) ? demandee : VERSIONS[1],
        capabilities: { tools: {}, resources: {} },
        serverInfo: { name: "teammj", title: "TeamMJ", version: "1.0.0" },
        instructions:
          "Accès en lecture seule aux mesures des clientes TeamMJ (coaching Time To Move). " +
          "Pour montrer l'évolution d'une cliente, appelle afficher_courbes : le visuel est celui de l'app, " +
          "inutile de redessiner un graphique. Les dates sont au format AAAA-MM-JJ.",
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: OUTILS });
    case "tools/call": {
      const nom = params?.name;
      const args = (params?.arguments ?? {}) as Record<string, unknown>;
      try {
        if (nom === "lister_clientes") return ok(id, await listerClientes(membre));
        if (nom === "afficher_courbes") return ok(id, await afficherCourbes(membre, args.cliente));
        return ko(id, -32602, `Outil inconnu : ${String(nom)}`);
      } catch (e) {
        console.error("[mcp] outil", nom, e);
        return ok(id, texte("Erreur en lisant la base TeamMJ. Réessaie dans un instant.", { isError: true }));
      }
    }
    case "resources/list":
      return ok(id, {
        resources: [{ uri: URI_VUE_COURBES, name: "Courbes de mesures", mimeType: "text/html;profile=mcp-app" }],
      });
    case "resources/templates/list":
      return ok(id, { resourceTemplates: [] });
    case "resources/read": {
      if (params?.uri !== URI_VUE_COURBES) return ko(id, -32602, "Ressource inconnue");
      return ok(id, {
        contents: [
          {
            uri: URI_VUE_COURBES,
            mimeType: "text/html;profile=mcp-app",
            text: VUE_COURBES_HTML,
            _meta: { ui: { prefersBorder: false } },
          },
        ],
      });
    }
    case "prompts/list":
      return ok(id, { prompts: [] });
    default:
      return ko(id, -32601, `Méthode non prise en charge : ${String(method)}`);
  }
}

function nonConnecte(req: NextRequest) {
  const meta = `${origine(req)}/.well-known/oauth-protected-resource`;
  return NextResponse.json(
    { error: "unauthorized", error_description: "Connexion TeamMJ requise" },
    { status: 401, headers: { "WWW-Authenticate": `Bearer resource_metadata="${meta}"` } },
  );
}

export async function POST(req: NextRequest) {
  const membre = await membreDepuisRequete(req);
  if (!membre) return nonConnecte(req);

  let corps: Rpc | Rpc[];
  try {
    corps = await req.json();
  } catch {
    return NextResponse.json(ko(null, -32700, "JSON invalide"), { status: 400 });
  }

  const messages = Array.isArray(corps) ? corps : [corps];
  const reponses = [];
  for (const m of messages) {
    // Les notifications (sans id) n'attendent pas de réponse
    if (m.id === undefined || m.id === null) continue;
    reponses.push(await traiter(m, membre));
  }
  if (!reponses.length) return new NextResponse(null, { status: 202 });
  return NextResponse.json(Array.isArray(corps) ? reponses : reponses[0]);
}

/** Pas de flux serveur → client : le GET n'est pas proposé */
export async function GET(req: NextRequest) {
  const membre = await membreDepuisRequete(req);
  if (!membre) return nonConnecte(req);
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}

export async function DELETE() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}

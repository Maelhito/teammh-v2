import { NextRequest, NextResponse } from "next/server";
import { membreAutorise } from "@/lib/mcp/acces";
import {
  DUREE_ACCES_S,
  DUREE_RAFRAICHISSEMENT_S,
  pkceValide,
  signer,
  verifier,
} from "@/lib/mcp/jetons";

export const dynamic = "force-dynamic";

/**
 * Échange du code contre les jetons, puis renouvellement (refresh_token).
 * Le rôle admin/coach est revérifié à chaque fois : un compte rétrogradé ne
 * peut plus renouveler son accès.
 */

const refus = (error: string, description: string, status = 400) =>
  NextResponse.json({ error, error_description: description }, { status, headers: { "Cache-Control": "no-store" } });

async function lireCorps(req: NextRequest): Promise<Record<string, string>> {
  const type = req.headers.get("content-type") ?? "";
  if (type.includes("application/json")) return (await req.json().catch(() => ({}))) as Record<string, string>;
  const form = await req.formData().catch(() => null);
  const out: Record<string, string> = {};
  form?.forEach((v, k) => { if (typeof v === "string") out[k] = v; });
  return out;
}

async function jetons(uid: string, clientId: string) {
  if (!(await membreAutorise(uid))) return refus("invalid_grant", "Ce compte n'a plus accès à TeamMJ.");
  return NextResponse.json(
    {
      access_token: signer("acces", { uid }, DUREE_ACCES_S),
      token_type: "Bearer",
      expires_in: DUREE_ACCES_S,
      refresh_token: signer("rafraichissement", { uid, clientId }, DUREE_RAFRAICHISSEMENT_S),
      scope: "mesures",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(req: NextRequest) {
  const c = await lireCorps(req);

  if (c.grant_type === "authorization_code") {
    const code = verifier<{ uid: string; clientId: string; redirectUri: string; challenge: string }>("code", c.code);
    if (!code) return refus("invalid_grant", "Code invalide ou expiré.");
    if (c.redirect_uri && c.redirect_uri !== code.redirectUri) return refus("invalid_grant", "redirect_uri différente.");
    if (c.client_id && c.client_id !== code.clientId) return refus("invalid_grant", "client_id différent.");
    if (!pkceValide(c.code_verifier ?? "", code.challenge)) return refus("invalid_grant", "code_verifier incorrect.");
    return jetons(code.uid, code.clientId);
  }

  if (c.grant_type === "refresh_token") {
    const r = verifier<{ uid: string; clientId: string }>("rafraichissement", c.refresh_token);
    if (!r) return refus("invalid_grant", "Jeton de renouvellement invalide ou expiré.");
    return jetons(r.uid, r.clientId);
  }

  return refus("unsupported_grant_type", "grant_type non pris en charge.");
}

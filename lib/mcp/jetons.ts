import { createHash, createHmac, timingSafeEqual } from "crypto";

/**
 * Jetons du connecteur Claude (OAuth du serveur MCP).
 *
 * Tout est signé, rien n'est stocké : un jeton = charge utile JSON + signature
 * HMAC. La clé vient de `MCP_SECRET` si elle existe, sinon elle est dérivée de la
 * clé service Supabase — changer l'une ou l'autre invalide tous les jetons
 * d'un coup (c'est le bouton « tout le monde se reconnecte »).
 *
 * Chaque jeton porte un `typ` : un code d'autorisation ne peut pas servir de
 * jeton d'accès, ni l'inverse.
 */

export type TypeJeton = "demande" | "code" | "acces" | "rafraichissement";

export const DUREE_ACCES_S = 24 * 3600;
export const DUREE_RAFRAICHISSEMENT_S = 60 * 24 * 3600;
export const DUREE_CODE_S = 5 * 60;
export const DUREE_DEMANDE_S = 15 * 60;

function cle(): Buffer {
  const propre = process.env.MCP_SECRET;
  if (propre) return Buffer.from(propre);
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!service) throw new Error("SUPABASE_SERVICE_ROLE_KEY manquante");
  return createHmac("sha256", service).update("teammj-connecteur-claude").digest();
}

const b64 = (b: Buffer | string) => Buffer.from(b).toString("base64url");

export function signer(typ: TypeJeton, donnees: Record<string, unknown>, dureeS: number): string {
  const charge = b64(JSON.stringify({ ...donnees, typ, exp: Math.floor(Date.now() / 1000) + dureeS }));
  const sig = b64(createHmac("sha256", cle()).update(charge).digest());
  return `${charge}.${sig}`;
}

/** Renvoie la charge utile si le jeton est intact, du bon type et pas expiré ; null sinon */
export function verifier<T extends Record<string, unknown>>(typ: TypeJeton, jeton: string | null | undefined): T | null {
  if (!jeton || typeof jeton !== "string") return null;
  const [charge, sig] = jeton.split(".");
  if (!charge || !sig) return null;
  const attendue = createHmac("sha256", cle()).update(charge).digest();
  const recue = Buffer.from(sig, "base64url");
  if (recue.length !== attendue.length || !timingSafeEqual(recue, attendue)) return null;
  try {
    const d = JSON.parse(Buffer.from(charge, "base64url").toString());
    if (d.typ !== typ || typeof d.exp !== "number" || d.exp < Date.now() / 1000) return null;
    return d as T;
  } catch {
    return null;
  }
}

/** PKCE S256 : sha256(verifier) en base64url doit redonner le challenge */
export function pkceValide(verifier: string, challenge: string): boolean {
  if (!verifier || !challenge) return false;
  return createHash("sha256").update(verifier).digest("base64url") === challenge;
}

/**
 * Seules les adresses de retour de Claude sont acceptées : un lien d'autorisation
 * fabriqué ailleurs ne peut donc jamais envoyer un code vers un site tiers.
 */
const RETOURS_CLAUDE = [
  "https://claude.ai/api/mcp/auth_callback",
  "https://claude.com/api/mcp/auth_callback",
];

export function retourAutorise(uri: string): boolean {
  if (RETOURS_CLAUDE.includes(uri)) return true;
  // En local, l'inspecteur MCP écoute sur localhost
  if (process.env.NODE_ENV === "development") {
    try {
      return new URL(uri).hostname === "localhost";
    } catch {
      return false;
    }
  }
  return false;
}

/** Origine publique du site (https://teammj-v2.vercel.app en prod) */
export function origine(req: Request): string {
  return new URL(req.url).origin;
}

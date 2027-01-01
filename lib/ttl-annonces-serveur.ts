import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import type { TtlAnnonce } from "@/lib/ttl-annonces";

/** L'annonce en cours : la plus récente pas encore expirée, ou null. */
export async function getAnnonceEnCours(): Promise<TtlAnnonce | null> {
  const admin = createSupabaseAdminClient();
  const { data } = await admin
    .from("ttl_annonces")
    .select("id, type, message, push, created_at, fin_at")
    .gt("fin_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data as TtlAnnonce | null) ?? null;
}

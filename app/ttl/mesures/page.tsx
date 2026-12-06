import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getEffectiveUser } from "@/lib/preview";
import { requireTtlAccess } from "@/lib/ttl-access";
import TtlHeader from "@/components/TtlHeader";
import TtlBottomNav from "@/components/TtlBottomNav";
import PreviewBanner from "@/components/PreviewBanner";
import MesuresClient from "@/app/mesures/MesuresClient";
import { ttlColors } from "@/lib/ttl-theme";

export const dynamic = "force-dynamic";

/**
 * Mesures et courbes de TTL. Même table et même interface que TTM : une cliente
 * passée par TTM retrouve directement tout son historique et ses courbes.
 */
export default async function TtlMesuresPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  const { userId, firstName, isPreview } = await getEffectiveUser(session);

  await requireTtlAccess(userId, isPreview);

  return (
    <div style={{ backgroundColor: ttlColors.bg, minHeight: "100vh", paddingBottom: 100 }}>
      {isPreview && <PreviewBanner name={firstName} />}

      <div className="mx-auto" style={{ maxWidth: 480 }}>
        <TtlHeader variant="page" title="Mes mesures" subtitle="Ton poids, tes mensurations, tes courbes et tes photos" />

        <div style={{ paddingTop: 20 }}>
          <MesuresClient variante="ttl" />
        </div>
      </div>

      <TtlBottomNav />
    </div>
  );
}

import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getEffectiveUser } from "@/lib/preview";
import { requireTtlAccess } from "@/lib/ttl-access";
import { getBatchCooking, getCalculCalories, getPlansAlimentaires, getRecettes } from "@/lib/ttl";
import { lirePreRemplissage } from "@/lib/calories-serveur";
import TtlHeader from "@/components/TtlHeader";
import TtlBottomNav from "@/components/TtlBottomNav";
import PreviewBanner from "@/components/PreviewBanner";
import TtlAlimentation from "./TtlAlimentation";
import { ttlColors } from "@/lib/ttl-theme";

export const dynamic = "force-dynamic";

export default async function TtlAlimentationPage({ searchParams }: { searchParams: Promise<{ recette?: string; calculateur?: string; jour?: string; onglet?: string }> }) {
  const { recette, calculateur, jour, onglet } = await searchParams;
  // ?jour=0…6 : ouvre la journée dans « Ma semaine » (lien « batch cooking du jour » de l'accueil).
  const jourInitial = jour != null && /^[0-6]$/.test(jour) ? Number(jour) : null;
  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  const { userId, firstName, isPreview } = await getEffectiveUser(session);

  await requireTtlAccess(userId, isPreview);

  const [plans, recettes, preRemplissage, calories, batchCooking] = await Promise.all([
    getPlansAlimentaires(),
    getRecettes(),
    lirePreRemplissage(userId),
    userId ? getCalculCalories(userId) : Promise.resolve({ calcul: null, fait: false }),
    userId ? getBatchCooking(userId) : Promise.resolve(null),
  ]);

  return (
    <div style={{ backgroundColor: ttlColors.bg, minHeight: "100vh", paddingBottom: 100 }}>
      {isPreview && <PreviewBanner name={firstName} />}

      <div className="mx-auto" style={{ maxWidth: 480 }}>
        <TtlHeader
          variant="page"
          title="Alimentation"
          subtitle="Ta semaine, tes plans alimentaires, tes recettes et tes équivalences"
          badge={batchCooking ? `🍱 Batch ${batchCooking.modele}` : undefined}
        />

        <TtlAlimentation plans={plans} recettes={recettes} recetteInitiale={recette} calcul={calories.calcul} preRemplissage={preRemplissage} ouvrirCalculateur={calculateur === "1"} batchCooking={batchCooking} jourInitial={jourInitial} ongletInitial={onglet} />
      </div>

      <TtlBottomNav />
    </div>
  );
}


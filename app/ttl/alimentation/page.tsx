import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getEffectiveUser } from "@/lib/preview";
import { requireTtlAccess } from "@/lib/ttl-access";
import { getCalculCalories, getPlansAlimentaires, getRecettes } from "@/lib/ttl";
import { lirePreRemplissage } from "@/lib/calories-serveur";
import TtlHeader from "@/components/TtlHeader";
import TtlBottomNav from "@/components/TtlBottomNav";
import PreviewBanner from "@/components/PreviewBanner";
import TtlAlimentation from "./TtlAlimentation";
import { ttlColors } from "@/lib/ttl-theme";

export const dynamic = "force-dynamic";

export default async function TtlAlimentationPage({ searchParams }: { searchParams: Promise<{ recette?: string; calculateur?: string }> }) {
  const { recette, calculateur } = await searchParams;
  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  const { userId, firstName, isPreview } = await getEffectiveUser(session);

  await requireTtlAccess(userId, isPreview);

  const [plans, recettes, preRemplissage, calories] = await Promise.all([
    getPlansAlimentaires(),
    getRecettes(),
    lirePreRemplissage(userId),
    userId ? getCalculCalories(userId) : Promise.resolve({ calcul: null, fait: false }),
  ]);

  return (
    <div style={{ backgroundColor: ttlColors.bg, minHeight: "100vh", paddingBottom: 100 }}>
      {isPreview && <PreviewBanner name={firstName} />}

      <div className="mx-auto" style={{ maxWidth: 480 }}>
        <TtlHeader variant="page" title="Alimentation" subtitle="Tes plans alimentaires, tes recettes et tes équivalences" />

        <TtlAlimentation plans={plans} recettes={recettes} recetteInitiale={recette} calcul={calories.calcul} preRemplissage={preRemplissage} ouvrirCalculateur={calculateur === "1"} />
      </div>

      <TtlBottomNav />
    </div>
  );
}


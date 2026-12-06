import { notFound, redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getEffectiveUser } from "@/lib/preview";
import { requireTtlAccess } from "@/lib/ttl-access";
import { getOnboardingModules, getWatchedVideoIds, getTtlQuestionnaire, getCalculCalories, getPlansAlimentaires } from "@/lib/ttl";
import { lirePreRemplissage } from "@/lib/calories-serveur";
import { computeTtlParcours } from "@/lib/ttl-unlock";
import TtlHeader from "@/components/TtlHeader";
import TtlBottomNav from "@/components/TtlBottomNav";
import PreviewBanner from "@/components/PreviewBanner";
import TtlModuleVideos from "./TtlModuleVideos";
import TtlQuestionnaire from "./TtlQuestionnaire";
import CalculateurCalories from "@/app/ttl/alimentation/CalculateurCalories";
import { ttlColors } from "@/lib/ttl-theme";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ id: string }>;
}

export default async function TtlModulePage({ params }: PageProps) {
  const { id } = await params;

  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  const { userId, firstName, isPreview } = await getEffectiveUser(session);

  await requireTtlAccess(userId, isPreview);

  const [modules, watchedIds, questionnaire, calories] = await Promise.all([
    getOnboardingModules(),
    userId ? getWatchedVideoIds(userId) : Promise.resolve(new Set<string>()),
    userId ? getTtlQuestionnaire(userId) : Promise.resolve({ reponses: null, complet: false }),
    userId ? getCalculCalories(userId) : Promise.resolve({ calcul: null, fait: false }),
  ]);

  const index = modules.findIndex((m) => m.id === id);
  if (index === -1) notFound();
  const moduleData = modules[index];

  const etat = computeTtlParcours(modules, watchedIds, { questionnaire: questionnaire.complet, calculateur: calories.fait })[index];
  if (!etat.debloque) redirect("/ttl?locked=1#parcours");

  const videos = moduleData.videos.map((v) => ({ ...v, watched: watchedIds.has(v.id) }));
  const videosVues = videos.every((v) => v.watched);

  // Module « apport journalier » : ce qu'on sait déjà d'elle, et les plans en ligne.
  const [preRemplissage, plans] = etat.devoir === "calculateur"
    ? await Promise.all([lirePreRemplissage(userId), getPlansAlimentaires()])
    : [null, []];
  const devoirFait = etat.devoir === "questionnaire" ? questionnaire.complet : etat.devoir === "calculateur" ? calories.fait : true;

  return (
    <div style={{ backgroundColor: ttlColors.bg, minHeight: "100vh", paddingBottom: 90 }}>
      {isPreview && <PreviewBanner name={firstName} />}

      <div className="mx-auto" style={{ maxWidth: 480 }}>
        <TtlHeader variant="page" back backHref="/ttl" title={`Module ${index + 1}`} subtitle={moduleData.titre} />

        <div style={{ padding: "0 16px" }}>
          {/* Vidéos, puis le devoir du module : questionnaire (module 1) ou calculateur (module 3) */}
          <TtlModuleVideos
            videos={videos}
            resteQuestionnaire={!devoirFait}
            etapeFinale={
              etat.devoir === "calculateur" && preRemplissage
                ? {
                    faite: calories.fait,
                    contenu: (
                      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                        <div style={{ background: ttlColors.surface, border: `1px solid ${ttlColors.surfaceBorder}`, borderRadius: 16, padding: "16px 18px" }}>
                          <p className="font-body" style={{ color: ttlColors.redBright, fontSize: 11, fontWeight: 700, letterSpacing: "0.04em", margin: "0 0 4px" }}>TON DEVOIR</p>
                          <p className="font-body" style={{ fontSize: 15, fontWeight: 700, color: ttlColors.text, margin: 0 }}>Calcule ton apport journalier</p>
                          <p className="font-body" style={{ fontSize: 12.5, color: ttlColors.muted, margin: "6px 0 0", lineHeight: 1.45 }}>
                            Réponds le plus précisément possible : ton objectif calorique et ton plan alimentaire en dépendent.
                            Tu retrouveras ton résultat dans l&apos;onglet Alimentation et dans ton profil.
                          </p>
                          <p className="font-body" style={{ fontSize: 12, color: calories.fait ? ttlColors.text : ttlColors.muted, margin: "10px 0 0", fontWeight: 600 }}>
                            {calories.fait ? "✓ Devoir validé" : "À faire"}
                          </p>
                        </div>
                        <CalculateurCalories
                          initial={calories.calcul}
                          preRemplissage={preRemplissage}
                          plans={[...new Set(plans.map((p) => p.calories))]}
                        />
                      </div>
                    ),
                  }
                : etat.avecQuestionnaire
                ? {
                    faite: questionnaire.complet,
                    contenu: (
                      <TtlQuestionnaire
                        initialReponses={questionnaire.reponses}
                        initialComplet={questionnaire.complet}
                        prenom={firstName ?? ""}
                        videosVues={videosVues}
                      />
                    ),
                  }
                : undefined
            }
          />
        </div>
      </div>

      <TtlBottomNav />
    </div>
  );
}

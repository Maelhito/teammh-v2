import Link from "next/link";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { getEffectiveUser } from "@/lib/preview";
import { requireTtlAccess } from "@/lib/ttl-access";
import {
  getOnboardingModules,
  getWatchedVideoIds,
  getProgrammes,
  computeCurrentPeriode,
  getChoixProgramme,
  programmeDeLaPeriode,
  joursDepuisDebut,
  getRecettes,
  recetteDuJour as tirerRecetteDuJour,
  getObjectif,
  getSeancesProgress,
  getTtlQuestionnaire,
  getCalculCalories,
  getBatchCooking,
} from "@/lib/ttl";
import { prioriteInfo } from "@/lib/ttl-menopause";
import { profilDepuisReponses, questionnaireDepartExige } from "@/lib/ttl-demarrage";
import TtlQuestionnaireDepart from "@/components/TtlQuestionnaireDepart";
import { lireDepartConnu } from "@/lib/ttl-demarrage-serveur";
import { computeTtlParcours, ttlParcoursTermine } from "@/lib/ttl-unlock";
import { ttlObjectifLabel, ttlObjectifEmoji, ttlObjectifTagline } from "@/lib/ttl-objectifs";
import { computeTtlBadges } from "@/lib/ttl-badges";
import { getStreak } from "@/lib/streak";
import { ttlColors, ttlHeaderGradient } from "@/lib/ttl-theme";
import { aujourdhuiDans, FUSEAU_PAR_DEFAUT } from "@/lib/temps";
import { getFuseau } from "@/lib/temps-serveur";
import { TTL_RECETTE_CATEGORIE_LABELS } from "@/lib/ttl";
import TtlHeader from "@/components/TtlHeader";
import TtlBottomNav from "@/components/TtlBottomNav";
import TtlParcoursTimeline from "@/components/TtlParcoursTimeline";
import PreviewBanner from "@/components/PreviewBanner";
import { TtlProgressRing } from "@/components/TtlUI";
import PushSubscriber from "@/components/PushSubscriber";
import TtlWelcomePopup from "@/components/TtlWelcomePopup";
import InstallAppBanner from "@/components/InstallAppBanner";
// 🎄 Bingo de décembre — éphémère, se retire seul le 1er janvier 2027 (voir lib/bingo-decembre.ts)
import BingoDecembre from "@/components/bingo-decembre/BingoDecembre";
import ClocheBingo from "@/components/bingo-decembre/ClocheBingo";
import { chargerBingoAccueil } from "@/lib/bingo-decembre-serveur";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
// ⭐ Campagne avis Google — 3 jours, se coupe seule le 8 décembre 2026.
import AvisGooglePopup from "@/components/AvisGooglePopup";
import TtlRappelMesures from "@/components/TtlRappelMesures";
import TtlParcoursRepliable from "@/components/TtlParcoursRepliable";
import TtlBatchDuJour from "@/components/TtlBatchDuJour";
import TtlBandeauAnnonce from "@/components/TtlBandeauAnnonce";
import { getAnnonceEnCours } from "@/lib/ttl-annonces-serveur";
import { getRappelMesures } from "@/lib/mesures-rappel";
import { campagneAvisOuverte } from "@/lib/avis-google-campagne";

export const dynamic = "force-dynamic";

const QUEST_STYLES: Record<string, { bg: string; emoji: string; label: string; href: string }> = {
  seance: { bg: "#3a1414", emoji: "🏋️", label: "Séance du mois", href: "/ttl/sport" },
};

interface PageProps {
  /** questionnaire=1 : rouvre le questionnaire de départ pour modifier ses réponses (lien du profil) */
  searchParams: Promise<{ locked?: string; questionnaire?: string; retour?: string }>;
}

export default async function TtlAccueilPage({ searchParams }: PageProps) {
  const { locked, questionnaire: rouvrir, retour } = await searchParams;

  const supabase = await createSupabaseServerClient();
  const { data: { session } } = await supabase.auth.getSession();
  const { userId, firstName, isPreview } = await getEffectiveUser(session);

  // Le fuseau est lu en même temps que l'accès : la période et la semaine se
  // comptent en jours DE LA CLIENTE, pas sur l'horloge du serveur.
  const [offre, fuseau] = await Promise.all([
    // L'accueil s'ouvre même sans questionnaire : c'est lui qui l'affiche en pop-up.
    requireTtlAccess(userId, isPreview, { sansQuestionnaire: true }),
    userId ? getFuseau(userId) : Promise.resolve(FUSEAU_PAR_DEFAUT),
  ]);
  const aujourdhui = aujourdhuiDans(fuseau);
  const bingoPromesse = chargerBingoAccueil(createSupabaseAdminClient(), userId, fuseau);
  const periode = offre?.date_debut ? computeCurrentPeriode(offre.date_debut, aujourdhui) : 1;

  const [modules, watchedIds, programmes, recettes, streakInfo, objectif, seancesProgress, questionnaire, choixId, calories, rappelMesures, batchCooking, annonce] = await Promise.all([
    getOnboardingModules(),
    userId ? getWatchedVideoIds(userId) : Promise.resolve(new Set<string>()),
    getProgrammes(),
    getRecettes(),
    userId ? getStreak(userId) : Promise.resolve({ streak_current: 0, streak_last_activity: null, streak_freezes: 0 }),
    userId ? getObjectif(userId) : Promise.resolve(null),
    userId ? getSeancesProgress(userId) : Promise.resolve([]),
    userId ? getTtlQuestionnaire(userId) : Promise.resolve({ reponses: null, complet: false }),
    userId ? getChoixProgramme(userId, periode) : Promise.resolve(null),
    userId ? getCalculCalories(userId) : Promise.resolve({ calcul: null, fait: false }),
    userId ? getRappelMesures(userId, aujourdhui) : Promise.resolve({ du: false, joursDepuis: null }),
    userId ? getBatchCooking(userId) : Promise.resolve(null),
    getAnnonceEnCours(),
  ]);
  // Sa priorité n°1 (questionnaire de départ) remplace l'objectif général de l'inscription dans l'en-tête.
  const priorite = prioriteInfo(profilDepuisReponses(questionnaire.reponses)?.priorite);
  // Questionnaire de départ en pop-up : obligatoire pour une cliente admise depuis sa mise en service,
  // tant qu'elle ne l'a pas envoyé (jamais en aperçu coach, qui montre l'app telle qu'elle est).
  // Rouvert aussi à sa demande, depuis son profil, pour remplir ou modifier ses réponses.
  const questionnaireObligatoire = !isPreview && !!userId && !questionnaire.complet && questionnaireDepartExige(offre?.date_debut);
  const questionnaireOuvert = questionnaireObligatoire || rouvrir === "1";
  const departConnu = questionnaireOuvert ? await lireDepartConnu(userId) : null;
  const enTeteObjectif = priorite
    ? { label: priorite.label, emoji: priorite.emoji, tagline: priorite.tagline }
    : { label: ttlObjectifLabel(objectif), emoji: ttlObjectifEmoji(objectif), tagline: ttlObjectifTagline(objectif) };
  // Jour de la semaine chez la cliente (0 = lundi), pour son batch cooking du jour.
  const jourSemaine = (new Date(`${aujourdhui}T12:00:00Z`).getUTCDay() + 6) % 7;

  const etats = computeTtlParcours(modules, watchedIds, { calculateur: calories.fait });
  const totalModules = modules.length;
  const completedModules = etats.filter((e) => e.termine).length;
  // Le module à faire : le premier disponible pas encore terminé (un module « bientôt disponible » n'en est pas un)
  const currentModuleIndex = etats.findIndex((e) => e.pret && !e.termine);
  const currentModule = currentModuleIndex >= 0 ? modules[currentModuleIndex] : null;
  const onboardingDone = ttlParcoursTermine(etats);

  /** Un programme dure 4 semaines : la progression du mois se compte sur les 4. */
  const SEMAINES_PAR_PERIODE = 4;
  const currentProgramme = programmeDeLaPeriode(programmes, periode, choixId);

  const recetteDuJour = tirerRecetteDuJour(recettes, aujourdhui);
  const seancesValidees = seancesProgress.length;

  // Tant que le parcours de démarrage n'est pas fini, c'est LA chose à faire : une grosse
  // carte en haut de l'accueil qui l'y emmène. Avant les premières vidéos, la cliente ne
  // peut pas comprendre comment l'app fonctionne.
  const premiereVisite = completedModules === 0 && watchedIds.size === 0;
  const etapeSuivante =
    !onboardingDone && currentModule && etats[currentModuleIndex].debloque
      ? { module: currentModule, numero: currentModuleIndex + 1, href: `/ttl/modules/${currentModule.id}` }
      : null;

  // Une fois le démarrage fini : le programme du mois
  let mission: { title: string; subtitle: string; detail: string; progress: number; href: string } | null = null;
  if (!etapeSuivante && currentProgramme && currentProgramme.videos.length > 0) {
    // Progression sur le mois entier : les séances validées sur les 4 semaines de la période.
    const ids = new Set(currentProgramme.videos.map((v) => v.id));
    const validees = new Set(
      seancesProgress.filter((p) => ids.has(p.video_id) && p.periode === periode).map((p) => `${p.semaine}:${p.video_id}`)
    ).size;
    const aFaire = currentProgramme.videos.length * SEMAINES_PAR_PERIODE;
    mission = {
      title: "Ton programme du mois",
      subtitle: currentProgramme.titre || "Programme du mois",
      detail: `${validees} / ${aFaire} séances ce mois-ci`,
      progress: Math.min(1, validees / aFaire),
      href: "/ttl/sport",
    };
  }

  const quests = [
    currentProgramme && currentProgramme.videos.length > 0 ? "seance" : null,
  ].filter(Boolean) as (keyof typeof QUEST_STYLES)[];

  const badges = computeTtlBadges({
    hasWatchedAny: watchedIds.size > 0,
    onboardingDone,
    seancesValidees,
    streakCurrent: streakInfo.streak_current,
    joursDepuisDebut: offre?.date_debut ? joursDepuisDebut(offre.date_debut, aujourdhui) : 0,
  });
  const badgesEarned = badges.filter((b) => b.earned).length;
  const bingo = await bingoPromesse;

  return (
    <div style={{ backgroundColor: ttlColors.bg, minHeight: "100vh", paddingBottom: 100 }}>
      {isPreview && <PreviewBanner name={firstName} />}
      {!isPreview && <PushSubscriber />}
      {departConnu && (
        <TtlQuestionnaireDepart
          prenom={firstName || ""}
          initial={departConnu}
          mode={questionnaireObligatoire ? "obligatoire" : "modifier"}
          retourHref={retour === "profil" ? "/ttl/profil" : "/ttl"}
          lectureSeule={isPreview}
        />
      )}
      {/* Les autres pop-ups attendent que le questionnaire soit envoyé */}
      {!isPreview && !questionnaireOuvert && <TtlWelcomePopup firstName={firstName || "toi"} objectifLabel={enTeteObjectif.label} premierModuleHref={premiereVisite && etapeSuivante ? etapeSuivante.href : null} />}
      {/* Pas par-dessus le pop-up de bienvenue d'une toute nouvelle cliente */}
      {!isPreview && !questionnaireOuvert && !premiereVisite && campagneAvisOuverte(fuseau, userId) && <AvisGooglePopup jour={aujourdhui} />}

      <div className="mx-auto" style={{ maxWidth: 480 }}>
        <TtlHeader
          variant="home"
          firstName={firstName || "toi"}
          offerLabel="TIME TO LIVE"
          streak={streakInfo.streak_current}
          freezes={streakInfo.streak_freezes}
          objectifLabel={enTeteObjectif.label}
          objectifEmoji={enTeteObjectif.emoji}
          right={bingo ? <ClocheBingo /> : undefined}
        />

        <div style={{ padding: "20px 20px 100px" }}>

          {/* Nouvelles recettes / nouveaux plans : publié par Julie depuis l'admin Nutrition */}
          {annonce && <TtlBandeauAnnonce annonce={annonce} />}

          {!isPreview && <InstallAppBanner />}

          {enTeteObjectif.tagline && (
            <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12.5, margin: "0 0 16px", lineHeight: 1.4 }}>
              {enTeteObjectif.tagline}
            </p>
          )}

          {/* 🎄 Bingo de décembre — tout en haut de l'accueil TTL (éphémère) */}
          {bingo && (
            <div style={{ marginBottom: 22 }}>
              <BingoDecembre etatInitial={bingo} prenom={firstName || "toi"} lectureSeule={isPreview && process.env.NODE_ENV !== "development"} app="ttl" />
            </div>
          )}

          {/* Démarrage pas fini : la carte qui fait entrer la cliente dans son parcours */}
          {etapeSuivante && (
            <Link href={etapeSuivante.href} style={{ textDecoration: "none", display: "block", marginBottom: 22 }}>
              <div style={{ background: ttlHeaderGradient, borderRadius: 20, padding: "22px 20px", boxShadow: "0 10px 30px rgba(178,34,34,0.35)" }}>
                <p className="font-body" style={{ color: "rgba(255,255,255,0.75)", fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", margin: "0 0 8px" }}>
                  {premiereVisite ? "👋 COMMENCE ICI" : `👉 TON ÉTAPE SUIVANTE · MODULE ${etapeSuivante.numero}`}
                </p>
                <p className="font-body" style={{ color: "#fff", fontSize: 19, fontWeight: 700, margin: "0 0 8px", lineHeight: 1.25 }}>
                  {premiereVisite ? "Découvre comment fonctionne ton app" : etapeSuivante.module.titre}
                </p>
                <p className="font-body" style={{ color: "rgba(255,255,255,0.85)", fontSize: 13.5, margin: "0 0 16px", lineHeight: 1.45 }}>
                  {premiereVisite
                    ? "Avant tout, regarde ta vidéo de bienvenue : elle t'explique comment utiliser l'app pour atteindre ton objectif. Ça prend quelques minutes."
                    : "Continue ton parcours de démarrage : chaque module t'explique une partie de ton app."}
                </p>
                <div style={{ background: "#fff", borderRadius: 12, padding: "12px 0", textAlign: "center" }}>
                  <span className="font-body" style={{ color: ttlColors.red, fontSize: 14, fontWeight: 800, letterSpacing: "0.02em" }}>
                    {premiereVisite ? "Je commence →" : "Continuer →"}
                  </span>
                </div>
              </div>
            </Link>
          )}

          {/* Toutes les 2 semaines : la carte n'apparaît que le jour des mesures. */}
          <TtlRappelMesures rappel={rappelMesures} />

          {totalModules > 0 && (
            <TtlParcoursRepliable termine={onboardingDone} count={`${completedModules}/${totalModules}`}>

              {locked === "1" && (
                <div className="font-body" style={{ marginBottom: 16, backgroundColor: ttlColors.card, border: "1px solid rgba(230,57,70,0.35)", borderRadius: 10, padding: "12px 16px" }}>
                  <p style={{ fontSize: "0.8rem", color: ttlColors.redBright, margin: 0 }}>
                    Ce module n&apos;est pas encore disponible.
                  </p>
                </div>
              )}

              <TtlParcoursTimeline modules={modules} etats={etats} />
            </TtlParcoursRepliable>
          )}

          {/* Le jour de batch cooking, dès que sa semaine est en place (onglet « Ma semaine »). */}
          {batchCooking && (
            <TtlBatchDuJour
              batch={batchCooking}
              // Seulement les recettes de sa semaine : la carte est rendue dans le navigateur.
              recettes={recettes.filter((r) => Object.values(batchCooking.semaine).some((menu) => Object.values(menu ?? {}).includes(r.id)))}
              jour={jourSemaine} plan={calories.calcul?.resultat.planSportRegulier ?? null} />
          )}

          {mission && (
            <Link href={mission.href} style={{ textDecoration: "none", display: "block" }}>
              <div style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 20, padding: 20, display: "flex", alignItems: "center", gap: 16 }}>
                <TtlProgressRing progress={mission.progress}>
                  <span className="font-body" style={{ color: ttlColors.text, fontSize: 15, fontWeight: 700 }}>{Math.round(mission.progress * 100)}%</span>
                </TtlProgressRing>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="font-body" style={{ color: ttlColors.redBright, fontSize: 11, fontWeight: 700, letterSpacing: "0.04em", margin: "0 0 4px" }}>{mission.title.toUpperCase()}</p>
                  <p className="font-body" style={{ color: ttlColors.text, fontSize: 14.5, fontWeight: 600, margin: 0, lineHeight: 1.3 }}>{mission.subtitle}</p>
                  <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12, margin: "3px 0 10px" }}>{mission.detail}</p>
                  <div style={{ background: ttlColors.red, borderRadius: 10, padding: "8px 0", textAlign: "center" }}>
                    <span className="font-body" style={{ color: "#fff", fontSize: 12, fontWeight: 700 }}>Continuer →</span>
                  </div>
                </div>
              </div>
            </Link>
          )}

          {recetteDuJour && (
            <>
              <p className="font-body" style={{ color: ttlColors.text, fontSize: 12, fontWeight: 700, letterSpacing: "0.03em", margin: "22px 0 10px" }}>
                🥗 Recette du jour
              </p>
              <Link href={`/ttl/alimentation?recette=${recetteDuJour.id}`} style={{ display: "block", textDecoration: "none", borderRadius: 16, overflow: "hidden", border: `1px solid ${ttlColors.cardBorder}`, background: ttlColors.card }}>
                <img
                  src={recetteDuJour.miniature_url ?? recetteDuJour.photo_url}
                  alt={recetteDuJour.titre}
                  draggable={false}
                  style={{ display: "block", width: "100%", aspectRatio: "1500 / 1054", objectFit: "cover", WebkitTouchCallout: "none", userSelect: "none" }}
                />
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "10px 14px" }}>
                  <span className="font-body" style={{ color: ttlColors.muted, fontSize: 12 }}>
                    {[recetteDuJour.categories.map((c) => TTL_RECETTE_CATEGORIE_LABELS[c]).join(", "), recetteDuJour.calories ? `${recetteDuJour.calories} kcal` : null].filter(Boolean).join(" · ")}
                  </span>
                  <span className="font-body" style={{ color: ttlColors.redBright, fontSize: 12, fontWeight: 700 }}>Voir en grand ›</span>
                </div>
              </Link>
            </>
          )}

          {quests.length > 0 && (
            <>
              <p className="font-body" style={{ color: ttlColors.text, fontSize: 12, fontWeight: 700, letterSpacing: "0.03em", margin: "22px 0 10px" }}>
                À explorer aujourd&apos;hui
              </p>
              <div style={{ display: "flex", gap: 10, overflowX: "auto", paddingBottom: 4 }}>
                {quests.map((key) => {
                  const q = QUEST_STYLES[key];
                  return (
                    <Link key={key} href={q.href} style={{ textDecoration: "none", flexShrink: 0 }}>
                      <div style={{ width: 112, background: q.bg, borderRadius: 16, padding: "14px 12px", textAlign: "center" }}>
                        <p style={{ fontSize: 26, margin: "0 0 8px" }}>{q.emoji}</p>
                        <p className="font-body" style={{ fontSize: 12, fontWeight: 600, color: "#fff", margin: 0, lineHeight: 1.3 }}>{q.label}</p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </>
          )}

          <Link href="/ttl/profil" style={{ textDecoration: "none" }}>
            <div style={{ marginTop: 20, background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, padding: "14px 16px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span style={{ fontSize: 20 }}>🏅</span>
                <p className="font-body" style={{ fontSize: 12.5, color: ttlColors.text, margin: 0 }}>
                  {badgesEarned} badge{badgesEarned > 1 ? "s" : ""} débloqué{badgesEarned > 1 ? "s" : ""} sur {badges.length}
                </p>
              </div>
              <span style={{ fontSize: 14, color: ttlColors.muted }}>›</span>
            </div>
          </Link>

        </div>
      </div>

      <TtlBottomNav />
    </div>
  );
}

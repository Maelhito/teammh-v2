"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ttlColors } from "@/lib/ttl-theme";
import { categorieAvecGout, TTL_PLAN_CALORIES, TTL_RECETTE_CALORIES, TTL_RECETTE_CATEGORIE_LABELS, TTL_RECETTE_GOUT_LABELS } from "@/lib/ttl";
import type { TtlPlanAlimentaire, TtlPlanPages, TtlRecette, TtlRecetteCategorie, TtlRecetteGout } from "@/lib/ttl";
import { TtlFilterChip } from "@/components/TtlUI";
import GuideEquivalences from "@/components/GuideEquivalences";
import CalculateurCalories from "./CalculateurCalories";
import PleinEcran from "./PleinEcran";
import LecteurPages, { protegeImage, protegeStyle } from "./LecteurPages";
import MaSemaine from "./MaSemaine";
import { bilanJour, creneauDe, groupeDuJour, joursDuGroupe, type BatchCooking, type CreneauId } from "@/lib/batch-cooking";
import type { CalculEnregistre, PreRemplissage } from "@/lib/calories";

interface Props {
  plans: TtlPlanAlimentaire[];
  recettes: TtlRecette[];
  /** Recette à ouvrir d'emblée (lien « Recette du jour » de l'accueil). */
  recetteInitiale?: string;
  /** Son dernier calcul d'apport journalier (module 3), ou null. */
  calcul: CalculEnregistre | null;
  /** Ce qu'on sait déjà de la cliente, pour pré-remplir le calculateur. */
  preRemplissage: PreRemplissage;
  /** Ouvre le calculateur d'emblée (lien « Mes calories » du profil). */
  ouvrirCalculateur?: boolean;
  /** Son batch cooking (onglet « Ma semaine »), ou null tant qu'elle n'a pas choisi son modèle. */
  batchCooking: BatchCooking | null;
  /** Jour à ouvrir d'emblée dans « Ma semaine » (0 = lundi). */
  jourInitial?: number | null;
  /** « recettes » ou « plans » : onglet à ouvrir d'emblée (bandeau d'annonce, notification). */
  ongletInitial?: string;
}

/** Repas en cours de remplissage depuis « Ma semaine » : l'onglet Recettes sert alors à choisir. */
interface Ajout {
  jour: number;
  creneau: CreneauId;
}

const ONGLETS = ["Ma semaine", "Plans alimentaires", "Recettes", "Équivalences"] as const;
const ONGLET_SEMAINE = 0, ONGLET_PLANS = 1, ONGLET_RECETTES = 2, ONGLET_EQUIVALENCES = 3;
const CATEGORIE_ORDER = Object.keys(TTL_RECETTE_CATEGORIE_LABELS) as TtlRecetteCategorie[];

/** « Œufs brouillés » → « oeufs brouilles » : la recherche ignore accents et majuscules. */
function normaliser(s: string): string {
  return s.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function formatKcal(calories: number) {
  return `${calories.toLocaleString("fr-FR")} kcal`;
}

export default function TtlAlimentation({ plans, recettes, recetteInitiale, calcul, preRemplissage, ouvrirCalculateur, batchCooking, jourInitial, ongletInitial }: Props) {
  const router = useRouter();
  const aOuvrir = recettes.find((r) => r.id === recetteInitiale && r.categories.length > 0) ?? null;
  const [onglet, setOnglet] = useState(aOuvrir || ongletInitial === "recettes" ? ONGLET_RECETTES : ouvrirCalculateur || ongletInitial === "plans" ? ONGLET_PLANS : ONGLET_SEMAINE);

  // Batch cooking : la semaine, le jour ouvert, et le repas en cours de choix.
  const [batch, setBatch] = useState<BatchCooking | null>(batchCooking);
  const [jourOuvert, setJourOuvert] = useState<number | null>(batchCooking && !aOuvrir ? jourInitial ?? null : null);
  const [ajout, setAjout] = useState<Ajout | null>(null);
  const [recetteVue, setRecetteVue] = useState<TtlRecette | null>(null);
  const [erreurSemaine, setErreurSemaine] = useState<string | null>(null);
  const [demandeCalcul, setDemandeCalcul] = useState(0);
  const plan = calcul?.resultat.planSportRegulier ?? null;
  const objectif = calcul?.reponses.objectif ?? null;

  /** Enregistre tout de suite à l'écran, puis sur le serveur ; revient en arrière si ça échoue. */
  async function enregistrer(nouveau: BatchCooking): Promise<boolean> {
    const avant = batch;
    setBatch(nouveau);
    setErreurSemaine(null);
    try {
      const res = await fetch("/api/ttl/batch-cooking", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(nouveau) });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error ?? "Ta semaine n'a pas été enregistrée, réessaie.");
      setBatch(d.batchCooking ?? nouveau);
      // Le modèle est aussi écrit en haut de la page (rendu par le serveur).
      if (!avant || avant.modele !== nouveau.modele) router.refresh();
      return true;
    } catch (e) {
      setBatch(avant);
      setErreurSemaine(e instanceof Error ? e.message : "Ta semaine n'a pas été enregistrée, réessaie.");
      return false;
    }
  }

  function commencerAjout(jour: number, creneau: CreneauId) {
    setAjout({ jour, creneau });
    setJourOuvert(null);
    setOnglet(ONGLET_RECETTES);
    window.scrollTo({ top: 0 });
  }

  async function choisirRecette(r: TtlRecette) {
    if (!ajout || !batch) return;
    const g = String(groupeDuJour(batch.modele, ajout.jour));
    const ok = await enregistrer({ ...batch, semaine: { ...batch.semaine, [g]: { ...(batch.semaine[g] ?? {}), [ajout.creneau]: r.id } } });
    if (!ok) return;
    const jour = ajout.jour;
    setAjout(null);
    setOnglet(ONGLET_SEMAINE);
    setJourOuvert(jour);
  }

  function annulerAjout() {
    const jour = ajout?.jour ?? null;
    setAjout(null);
    setOnglet(ONGLET_SEMAINE);
    setJourOuvert(jour);
  }

  // Ce qu'il reste à placer dans la journée, affiché pendant le choix d'une recette.
  const resteAjout = (() => {
    if (!ajout || !batch || plan == null) return null;
    const g = groupeDuJour(batch.modele, ajout.jour);
    const sansCeRepas: BatchCooking = { ...batch, creneaux: batch.creneaux.filter((c) => c !== ajout.creneau) };
    return plan - bilanJour(sansCeRepas, g, new Map(recettes.map((r) => [r.id, r])), plan).total;
  })();

  // On change d'onglet uniquement en touchant les boutons : plus de glissement
  // gauche/droite entre les panneaux, qui basculait d'onglet au moindre scroll
  // un peu en biais. Les panneaux restent montés (display: none) pour garder
  // leur état (plan choisi, filtres, recherche du guide).
  function allerA(index: number) {
    if (ajout && index !== ONGLET_RECETTES) setAjout(null);
    setOnglet(index);
  }

  return (
    <div style={{ padding: "20px 0 100px" }}>
      <div style={{ margin: "0 20px 18px", display: "grid", gridTemplateColumns: "repeat(4, 1fr)", background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 14, padding: 4 }}>
        {ONGLETS.map((label, i) => (
          <button
            key={label}
            onClick={() => allerA(i)}
            aria-pressed={onglet === i}
            className="font-body"
            style={{
              background: onglet === i ? ttlColors.red : "transparent",
              color: onglet === i ? "#fff" : ttlColors.muted,
              border: "none", borderRadius: 10, padding: "10px 2px",
              fontSize: 12, lineHeight: 1.2, fontWeight: onglet === i ? 700 : 500, cursor: "pointer",
              transition: "background 0.2s",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      <div style={{ ...panneauStyle, display: onglet === ONGLET_SEMAINE ? "block" : "none" }}>
        {erreurSemaine && (
          <p className="font-body" role="alert" style={{ color: ttlColors.error, fontSize: 13, fontWeight: 600, margin: "0 0 10px" }}>{erreurSemaine}</p>
        )}
        <MaSemaine
          recettes={recettes}
          batch={batch}
          plan={plan}
          objectif={objectif}
          enregistrer={enregistrer}
          jourOuvert={jourOuvert}
          setJourOuvert={setJourOuvert}
          onAjouter={commencerAjout}
          onVoirRecette={setRecetteVue}
          onCalculer={() => { setOnglet(ONGLET_PLANS); setDemandeCalcul((n) => n + 1); }}
        />
      </div>
      <div style={{ ...panneauStyle, display: onglet === ONGLET_PLANS ? "block" : "none" }}>
        <PanneauPlans plans={plans} calculInitial={calcul} preRemplissage={preRemplissage} ouvrirCalculateur={!!ouvrirCalculateur && !aOuvrir} demandeCalcul={demandeCalcul} />
      </div>
      <div style={{ ...panneauStyle, display: onglet === ONGLET_RECETTES ? "block" : "none" }}>
        <PanneauRecettes
          recettes={recettes}
          recetteInitiale={aOuvrir}
          ajout={ajout && batch ? { ...ajout, jours: joursDuGroupe(batch.modele, groupeDuJour(batch.modele, ajout.jour)), reste: resteAjout } : null}
          onChoisir={choisirRecette}
          onAnnuler={annulerAjout}
        />
      </div>
      <div style={{ ...panneauStyle, display: onglet === ONGLET_EQUIVALENCES ? "block" : "none" }}>
        <GuideEquivalences variante="ttl" />
      </div>
      {recetteVue && (
        <LecteurPages titre={recetteVue.titre} libelle="Recette" pages={[recetteVue.photo_url]} depart={0} onClose={() => setRecetteVue(null)} />
      )}
      <style>{`.ttl-alim-slider::-webkit-scrollbar { display: none; }`}</style>
    </div>
  );
}

const panneauStyle: React.CSSProperties = {
  width: "100%", padding: "0 20px", boxSizing: "border-box",
};

/* ------------------------------------------------------------------ */
/* Plans alimentaires                                                  */
/* ------------------------------------------------------------------ */

function PanneauPlans({ plans, calculInitial, preRemplissage, ouvrirCalculateur, demandeCalcul }: {
  plans: TtlPlanAlimentaire[]; calculInitial: CalculEnregistre | null; preRemplissage: PreRemplissage; ouvrirCalculateur: boolean;
  /** Augmente quand « Ma semaine » demande d'ouvrir le calculateur. */
  demandeCalcul: number;
}) {
  const niveaux: number[] = TTL_PLAN_CALORIES.filter((c) => plans.some((p) => p.calories === c));
  const [calcul, setCalcul] = useState(calculInitial);
  /** Le plan mis en avant : celui de l'objectif avec 2 à 3 séances par semaine. */
  const conseille = calcul?.resultat.planSportRegulier ?? null;
  const [calories, setCalories] = useState<number | null>(conseille != null && niveaux.includes(conseille) ? conseille : niveaux[0] ?? null);
  const [calculateurOuvert, setCalculateurOuvert] = useState(ouvrirCalculateur);
  useEffect(() => { if (demandeCalcul > 0) setCalculateurOuvert(true); }, [demandeCalcul]);
  const plansDuNiveau = plans.filter((p) => p.calories === calories);
  const [choisiId, setChoisiId] = useState<string | null>(plansDuNiveau[0]?.id ?? null);
  const choisi = plans.find((p) => p.id === choisiId) ?? null;

  const cache = useRef(new Map<string, TtlPlanPages>());
  const [contenu, setContenu] = useState<TtlPlanPages | null>(null);
  const [erreur, setErreur] = useState(false);
  const [pageOuverte, setPageOuverte] = useState<number | null>(null);

  useEffect(() => {
    if (!choisiId) return;
    const enCache = cache.current.get(choisiId);
    setErreur(false);
    if (enCache) { setContenu(enCache); return; }
    setContenu(null);
    let annule = false;
    fetch(`/api/ttl/plans-alimentaires/${choisiId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: TtlPlanPages) => {
        cache.current.set(choisiId, d);
        if (!annule) setContenu(d);
      })
      .catch(() => { if (!annule) setErreur(true); });
    return () => { annule = true; };
  }, [choisiId]);

  function choisirNiveau(c: number) {
    setCalories(c);
    setChoisiId(plans.find((p) => p.calories === c)?.id ?? null);
  }

  if (plans.length === 0) {
    return <p className="font-body" style={{ color: ttlColors.muted, fontSize: 13 }}>Les plans alimentaires arrivent bientôt.</p>;
  }

  return (
    <div>
      {calcul ? (
        <div style={{ marginBottom: 16 }}>
          {/* Le petit rappel pour une semaine sans sport (blessure, imprévu…), seulement
              s'il mène à un autre plan : sinon il ne change rien pour elle. */}
          {calcul.resultat.planPeuDeSport !== calcul.resultat.planSportRegulier && (
          <p className="font-body" style={{ background: ttlColors.card, border: `1px dashed ${ttlColors.cardBorder}`, borderRadius: 12, padding: "9px 12px", color: ttlColors.textSoft, fontSize: 12.5, lineHeight: 1.4, margin: "0 0 8px" }}>
            Pas pu faire de séance cette semaine ? Ton plan conseillé : <strong style={{ color: ttlColors.text }}>{formatKcal(calcul.resultat.planPeuDeSport)}</strong>
            {" "}(objectif exact {formatKcal(calcul.resultat.peuDeSport)}).
          </p>
          )}
          <button
            onClick={() => setCalculateurOuvert(true)}
            className="font-body"
            style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", cursor: "pointer", background: ttlColors.card, border: `1.5px solid ${ttlColors.red}`, borderRadius: 16, padding: "12px 14px" }}
          >
            <span style={{ fontSize: 24 }}>🔥</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span style={{ display: "block", color: ttlColors.muted, fontSize: 12 }}>Avec 2 à 3 séances par semaine</span>
              <span style={{ display: "block", color: ttlColors.text, fontSize: 15, fontWeight: 800, marginTop: 1 }}>
                Ton plan conseillé : {formatKcal(calcul.resultat.planSportRegulier)}
              </span>
              <span style={{ display: "block", color: ttlColors.muted, fontSize: 12, marginTop: 2 }}>
                Ton objectif exact : {formatKcal(calcul.resultat.sportRegulier)} · touche pour recalculer
              </span>
            </span>
            <span style={{ color: ttlColors.redBright, fontSize: 22, fontWeight: 700 }}>›</span>
          </button>
        </div>
      ) : (
        <button
          onClick={() => setCalculateurOuvert(true)}
          className="font-body"
          style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", cursor: "pointer", background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, padding: "12px 14px", marginBottom: 16 }}
        >
          <span style={{ fontSize: 24 }}>🔥</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", color: ttlColors.text, fontSize: 14.5, fontWeight: 700 }}>Quel plan choisir ?</span>
            <span style={{ display: "block", color: ttlColors.muted, fontSize: 12.5, marginTop: 2 }}>Calcule ton apport journalier</span>
          </span>
          <span style={{ color: ttlColors.redBright, fontSize: 22, fontWeight: 700 }}>›</span>
        </button>
      )}

      <p className="font-body" style={{ color: ttlColors.offWhite, fontSize: 14, lineHeight: 1.5, margin: "0 0 14px" }}>
        <strong>1.</strong> Choisis ton apport calorique.<br />
        <strong>2.</strong> Feuillette ton plan, touche une page pour l&apos;agrandir.
      </p>

      {/* Au-delà de 5 apports, une seule ligne devient trop serrée sur téléphone : on passe sur 2 lignes de 3. */}
      <div style={{ display: "grid", gridTemplateColumns: `repeat(${niveaux.length > 5 ? 3 : niveaux.length}, 1fr)`, gap: 6, marginBottom: plansDuNiveau.length > 1 ? 10 : 18 }}>
        {niveaux.map((c) => {
          const actif = calories === c;
          return (
            <button
              key={c}
              onClick={() => choisirNiveau(c)}
              className="font-body"
              style={{
                background: actif ? ttlColors.red : ttlColors.card,
                border: `1px solid ${actif ? ttlColors.red : ttlColors.cardBorder}`,
                borderRadius: 12, padding: "10px 2px", cursor: "pointer", color: actif ? "#fff" : ttlColors.offWhite,
              }}
            >
              <span style={{ display: "block", fontSize: 15, fontWeight: 800 }}>{c.toLocaleString("fr-FR")}</span>
              <span style={{ display: "block", fontSize: 10, color: actif ? "rgba(255,255,255,0.85)" : ttlColors.muted }}>{conseille === c ? "kcal · toi" : "kcal"}</span>
            </button>
          );
        })}
      </div>

      {plansDuNiveau.length > 1 && (
        <div className="ttl-alim-slider" style={{ display: "flex", gap: 8, overflowX: "auto", overscrollBehaviorX: "contain", scrollbarWidth: "none", margin: "0 -20px 18px", padding: "0 20px" }}>
          {plansDuNiveau.map((p) => (
            <TtlFilterChip key={p.id} active={p.id === choisiId} onClick={() => setChoisiId(p.id)}>Plan N°{p.numero}</TtlFilterChip>
          ))}
        </div>
      )}

      {choisi && (
        <>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
            <p className="font-body" style={{ color: ttlColors.text, fontSize: 16, fontWeight: 700, margin: 0 }}>Plan N°{choisi.numero} · {formatKcal(choisi.calories)}</p>
            <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12, margin: 0 }}>{choisi.nb_pages} pages</p>
          </div>

          {erreur ? (
            <p className="font-body" style={{ color: ttlColors.muted, fontSize: 13, padding: "40px 0", textAlign: "center" }}>
              Impossible d&apos;afficher ce plan. Vérifie ta connexion et réessaie.
            </p>
          ) : (
            <Eventail key={choisi.id} miniatures={contenu?.miniatures ?? null} onOpen={setPageOuverte} />
          )}
        </>
      )}

      {choisi && contenu && pageOuverte !== null && (
        <LecteurPages
          titre={`Plan N°${choisi.numero} · ${formatKcal(choisi.calories)}`}
          pages={contenu.pages}
          depart={pageOuverte}
          onClose={() => setPageOuverte(null)}
        />
      )}

      {calculateurOuvert && (
        <PleinEcran titre="🔥 Mon apport journalier" onClose={() => setCalculateurOuvert(false)}>
          <CalculateurCalories
            initial={calcul}
            preRemplissage={preRemplissage}
            plans={niveaux}
            onEnregistre={(c) => {
              setCalcul(c);
              if (niveaux.includes(c.resultat.planSportRegulier)) choisirNiveau(c.resultat.planSportRegulier);
            }}
            onVoirPlan={(c) => { choisirNiveau(c); setCalculateurOuvert(false); }}
          />
        </PleinEcran>
      )}
    </div>
  );
}

/**
 * Les pages du plan déployées en éventail : la page courante au centre, les suivantes
 * et précédentes inclinées de part et d'autre. On glisse pour feuilleter.
 */
function Eventail({ miniatures, onOpen }: { miniatures: string[] | null; onOpen: (index: number) => void }) {
  const [courant, setCourant] = useState(0);
  const [decalage, setDecalage] = useState(0);
  const [deploye, setDeploye] = useState(false);
  const [ratio, setRatio] = useState(4 / 3);
  const [largeur, setLargeur] = useState(320);
  const conteneur = useRef<HTMLDivElement>(null);
  const geste = useRef<{ x: number; index: number; bouge: boolean } | null>(null);

  const total = miniatures?.length ?? 5;
  const largeurCarte = largeur * 0.74;
  const hauteurCarte = largeurCarte / ratio;
  const pas = largeurCarte * 0.42;

  useLayoutEffect(() => {
    const el = conteneur.current;
    if (!el) return;
    // Onglet masqué (display: none) : largeur 0, on garde la dernière connue.
    const observer = new ResizeObserver(() => { if (el.clientWidth > 0) setLargeur(el.clientWidth); });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // L'éventail s'ouvre une fois les miniatures prêtes : les cartes partent empilées puis se déploient.
  useEffect(() => {
    if (!miniatures) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setDeploye(true)));
    return () => cancelAnimationFrame(id);
  }, [miniatures]);

  function aller(index: number) {
    setCourant(Math.max(0, Math.min(total - 1, index)));
  }

  function onPointerDown(e: React.PointerEvent) {
    const carte = (e.target as HTMLElement).closest<HTMLElement>("[data-page]");
    geste.current = { x: e.clientX, index: carte ? Number(carte.dataset.page) : -1, bouge: false };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function onPointerMove(e: React.PointerEvent) {
    const g = geste.current;
    if (!g) return;
    const dx = e.clientX - g.x;
    if (Math.abs(dx) > 6) g.bouge = true;
    if (g.bouge) setDecalage(dx);
  }

  function onPointerUp(e: React.PointerEvent) {
    const g = geste.current;
    geste.current = null;
    if (!g) return;
    const dx = e.clientX - g.x;
    setDecalage(0);

    if (!g.bouge) {
      if (g.index < 0 || !miniatures) return;
      if (g.index === courant) onOpen(courant);
      else aller(g.index);
      return;
    }
    // Un geste franc tourne au moins une page, même court.
    const pages = Math.abs(dx) < pas * 0.5 ? Math.sign(dx) : Math.round(dx / pas);
    aller(courant - pages);
  }

  const enGeste = decalage !== 0;
  const position = courant - decalage / pas;

  // overflow "clip" et non "hidden" : un bloc "hidden" reste défilable par le focus des flèches.
  return (
    <div style={{ margin: "0 -20px", overflow: "clip", ...protegeStyle }}>
      <div
        ref={conteneur}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { geste.current = null; setDecalage(0); }}
        style={{ position: "relative", height: hauteurCarte + 70, touchAction: "pan-y", cursor: enGeste ? "grabbing" : "grab" }}
      >
        {Array.from({ length: total }, (_, i) => {
          const o = i - position;
          const distance = Math.abs(o);
          if (distance > 4.5) return null;
          const ouvert = deploye ? 1 : 0;
          const transform = [
            "translateX(-50%)",
            `translateX(${o * pas * ouvert}px)`,
            `translateY(${distance * 10 * ouvert}px)`,
            `rotate(${o * 8 * ouvert}deg)`,
            `scale(${1 - Math.min(distance, 4) * 0.07 * ouvert})`,
          ].join(" ");
          return (
            <div
              key={i}
              data-page={i}
              style={{
                position: "absolute", left: "50%", top: 22, width: largeurCarte, height: hauteurCarte,
                transform, transformOrigin: "50% 120%",
                zIndex: 100 - Math.round(distance * 10),
                opacity: distance > 3.5 ? Math.max(0, 4.5 - distance) : 1,
                transition: enGeste ? "none" : `transform 0.55s cubic-bezier(.2,.9,.25,1.15) ${deploye ? 0 : distance * 45}ms, opacity 0.3s`,
                borderRadius: 12, overflow: "hidden", background: miniatures ? "#fff" : ttlColors.card,
                border: `1.5px solid ${miniatures ? ttlColors.photoBorder : ttlColors.cardBorder}`,
                boxShadow: `0 ${10 + distance * 4}px ${24 + distance * 6}px rgba(0,0,0,${0.55 - Math.min(distance, 3) * 0.08})`,
              }}
            >
              {miniatures && (
                <img
                  src={miniatures[i]}
                  alt={`Page ${i + 1}`}
                  loading={distance < 3 ? "eager" : "lazy"}
                  onLoad={i === 0 ? (e) => { const im = e.currentTarget; if (im.naturalHeight) setRatio(im.naturalWidth / im.naturalHeight); } : undefined}
                  {...protegeImage}
                  style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", pointerEvents: "none", ...protegeStyle }}
                />
              )}
              {/* Les cartes du fond s'assombrissent pour que la page courante ressorte. */}
              <div style={{ position: "absolute", inset: 0, background: "#000", opacity: Math.min(distance, 3) * 0.14, transition: enGeste ? "none" : "opacity 0.4s", pointerEvents: "none" }} />
            </div>
          );
        })}
      </div>

      <div style={{ padding: "0 20px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <button onClick={() => aller(courant - 1)} disabled={courant === 0 || !miniatures} aria-label="Page précédente" style={{ ...flechePetiteStyle, opacity: courant === 0 ? 0.3 : 1 }}>‹</button>
        <div style={{ textAlign: "center" }}>
          <p className="font-body" style={{ color: ttlColors.text, fontSize: 13, fontWeight: 700, margin: 0 }}>
            {miniatures ? `Page ${courant + 1} / ${total}` : " "}
          </p>
          <p className="font-body" style={{ color: ttlColors.muted, fontSize: 11, margin: "2px 0 0" }}>Glisse pour feuilleter · touche pour agrandir</p>
        </div>
        <button onClick={() => aller(courant + 1)} disabled={courant === total - 1 || !miniatures} aria-label="Page suivante" style={{ ...flechePetiteStyle, opacity: courant === total - 1 ? 0.3 : 1 }}>›</button>
      </div>
    </div>
  );
}

const flechePetiteStyle: React.CSSProperties = {
  width: 38, height: 38, borderRadius: "50%", border: `1px solid ${ttlColors.cardBorder}`, background: ttlColors.card, color: ttlColors.text, fontSize: 20, cursor: "pointer", flexShrink: 0,
};


/* ------------------------------------------------------------------ */
/* Recettes                                                            */
/* ------------------------------------------------------------------ */

function PanneauRecettes({ recettes, recetteInitiale, ajout, onChoisir, onAnnuler }: {
  recettes: TtlRecette[];
  recetteInitiale: TtlRecette | null;
  /** Choix d'une recette pour « Ma semaine » : les jours concernés et les kcal qu'il reste à placer. */
  ajout?: (Ajout & { jours: string; reste: number | null }) | null;
  onChoisir?: (r: TtlRecette) => void;
  onAnnuler?: () => void;
}) {
  const [categorie, setCategorie] = useState<TtlRecetteCategorie>(recetteInitiale?.categories[0] ?? "repas");
  // En choisissant pour « Ma semaine », la catégorie est celle du repas à remplir.
  const creneauAjout = ajout ? creneauDe(ajout.creneau) : null;
  useEffect(() => {
    if (!creneauAjout) return;
    setCategorie(creneauAjout.categorie);
    setGout("tout");
    setCalories("toutes");
    setOuverte(null);
    setRecherche("");
  }, [creneauAjout?.id, ajout?.jour]); // eslint-disable-line react-hooks/exhaustive-deps
  const [gout, setGout] = useState<TtlRecetteGout | "tout">("tout");
  const [calories, setCalories] = useState<number | "toutes">("toutes");
  // Ordre alphabétique : plus simple pour retrouver une recette.
  const triees = useMemo(() => [...recettes].sort((a, b) => a.titre.localeCompare(b.titre, "fr", { sensitivity: "base" })), [recettes]);
  const [recherche, setRecherche] = useState("");
  const [ouverte, setOuverte] = useState<number | null>(() => {
    if (!recetteInitiale) return null;
    const index = triees.filter((r) => r.categories.includes(recetteInitiale.categories[0])).findIndex((r) => r.id === recetteInitiale.id);
    return index >= 0 ? index : null;
  });

  // Recherche : tous les mots tapés doivent être dans le nom (sans tenir compte des accents).
  // Hors « Ma semaine », elle cherche dans toutes les catégories.
  const mots = normaliser(recherche).split(" ").filter(Boolean);
  const enRecherche = mots.length > 0;
  const avecGout = categorieAvecGout(categorie) && !(enRecherche && !ajout);
  const filtrees = enRecherche
    ? triees.filter((r) => (ajout ? r.categories.includes(categorie) : true) && mots.every((m) => normaliser(r.titre).includes(m)))
    : triees.filter((r) =>
      r.categories.includes(categorie)
      && (!avecGout || gout === "tout" || r.gout === gout)
      && (calories === "toutes" || r.calories === calories));

  return (
    <div>
      {ajout && creneauAjout && (
        <div style={{ position: "sticky", top: 8, zIndex: 5, background: ttlColors.card, border: `1.5px solid ${ttlColors.red}`, borderRadius: 16, padding: "12px 14px", marginBottom: 12, boxShadow: "0 8px 24px rgba(0,0,0,0.18)", display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontSize: 24 }}>{creneauAjout.emoji}</span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="font-body" style={{ color: ttlColors.text, fontSize: 14, fontWeight: 800, margin: 0 }}>Choisis {creneauAjout.court}</p>
            <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 12, margin: "2px 0 0", lineHeight: 1.35 }}>
              Pour le {ajout.jours}
              {ajout.reste != null && <> · il te reste <strong style={{ color: ttlColors.text }}>{formatKcal(Math.max(0, ajout.reste))}</strong> sur ta journée</>}
            </p>
          </div>
          <button onClick={onAnnuler} className="font-body" style={{ background: "none", border: "none", color: ttlColors.redBright, fontSize: 12.5, fontWeight: 700, cursor: "pointer", padding: 0 }}>Annuler</button>
        </div>
      )}

      <div style={{ position: "relative", marginBottom: 10 }}>
        <span aria-hidden style={{ position: "absolute", left: 13, top: "50%", transform: "translateY(-50%)", fontSize: 15, opacity: 0.6 }}>🔍</span>
        <input
          type="text"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          value={recherche}
          onChange={(e) => { setRecherche(e.target.value); setOuverte(null); }}
          placeholder={ajout && creneauAjout ? `Rechercher ${creneauAjout.court}` : "Rechercher une recette (ex. muffin)"}
          aria-label="Rechercher une recette"
          className="font-body"
          // 16 px : en dessous, Safari zoome toute la page au toucher du champ.
          style={{ width: "100%", boxSizing: "border-box", background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 14, padding: "12px 40px 12px 38px", color: ttlColors.text, fontSize: 16, outline: "none", WebkitAppearance: "none" }}
        />
        {recherche && (
          <button onClick={() => { setRecherche(""); setOuverte(null); }} aria-label="Effacer la recherche" style={{ position: "absolute", right: 8, top: "50%", transform: "translateY(-50%)", width: 28, height: 28, borderRadius: "50%", border: "none", background: ttlColors.control, color: ttlColors.text, fontSize: 13, cursor: "pointer" }}>✕</button>
        )}
      </div>
      {enRecherche && (
        <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 12.5, margin: "0 0 12px" }}>
          {filtrees.length} recette{filtrees.length > 1 ? "s" : ""} pour « {recherche.trim()} »
        </p>
      )}

      {/* 2 × 2 : sur 4 colonnes, « Petit-déjeuner » se coupait en deux lignes sur téléphone. */}
      {!ajout && !enRecherche && (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(2, 1fr)", gap: 6, marginBottom: 10 }}>
        {CATEGORIE_ORDER.map((c) => {
          const actif = categorie === c;
          return (
            <button
              key={c}
              onClick={() => { setCategorie(c); setGout("tout"); setCalories("toutes"); }}
              className="font-body"
              style={{
                background: actif ? ttlColors.red : ttlColors.card,
                border: `1px solid ${actif ? ttlColors.red : ttlColors.cardBorder}`,
                color: actif ? "#fff" : ttlColors.offWhite,
                borderRadius: 12, padding: "11px 4px", fontSize: 13, fontWeight: actif ? 700 : 500, cursor: "pointer",
              }}
            >
              {TTL_RECETTE_CATEGORIE_LABELS[c]}
            </button>
          );
        })}
      </div>
      )}

      {avecGout && (
        <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
          <TtlFilterChip active={gout === "tout"} onClick={() => setGout("tout")}>Tout</TtlFilterChip>
          {(Object.keys(TTL_RECETTE_GOUT_LABELS) as TtlRecetteGout[]).map((g) => (
            <TtlFilterChip key={g} active={gout === g} onClick={() => setGout(g)}>{TTL_RECETTE_GOUT_LABELS[g]}</TtlFilterChip>
          ))}
        </div>
      )}

      {!enRecherche && (
      <div className="ttl-alim-slider" style={{ display: "flex", gap: 8, marginBottom: 16, overflowX: "auto", scrollbarWidth: "none" }}>
        <TtlFilterChip active={calories === "toutes"} onClick={() => setCalories("toutes")}>Toutes</TtlFilterChip>
        {TTL_RECETTE_CALORIES[categorie].map((k) => (
          <TtlFilterChip key={k} active={calories === k} onClick={() => setCalories(k)}>{k} kcal</TtlFilterChip>
        ))}
      </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 12, ...protegeStyle }}>
        {filtrees.map((r, i) => (
          <div key={r.id}>
          <button
            onClick={() => setOuverte(i)}
            aria-label={r.titre}
            style={{ position: "relative", display: "block", width: "100%", padding: 0, border: `1.5px solid ${ttlColors.photoBorder}`, boxShadow: ttlColors.photoShadow, borderRadius: 14, overflow: "hidden", background: ttlColors.card, cursor: "zoom-in", aspectRatio: "1500 / 1054" }}
          >
            <img
              src={r.miniature_url ?? r.photo_url}
              alt={r.titre}
              loading={i < 2 ? "eager" : "lazy"}
              {...protegeImage}
              style={{ display: "block", width: "100%", height: "100%", objectFit: "cover", ...protegeStyle }}
            />
            {/* Sans ce repère, les clientes ne devinaient pas qu'on peut ouvrir la recette en grand. */}
            <span
              className="font-body"
              style={{ position: "absolute", right: 10, bottom: 10, display: "flex", alignItems: "center", gap: 6, background: "rgba(0,0,0,0.72)", color: "#fff", fontSize: 12.5, fontWeight: 700, padding: "7px 12px", borderRadius: 20, pointerEvents: "none" }}
            >
              🔍 Agrandir
            </span>
            {/* Les calories distinguent deux recettes du même nom (portions de plans différents). */}
            {(ajout || enRecherche) && r.calories != null && (
              <span className="font-body" style={{ position: "absolute", left: 10, top: 10, background: "rgba(0,0,0,0.72)", color: "#fff", fontSize: 12.5, fontWeight: 800, padding: "5px 10px", borderRadius: 20, pointerEvents: "none" }}>
                {formatKcal(r.calories)}
              </span>
            )}
          </button>
          {ajout && (
            <button
              onClick={() => onChoisir?.(r)}
              className="font-body"
              style={{ width: "100%", marginTop: 6, background: ttlColors.red, color: "#fff", border: "none", borderRadius: 12, padding: "11px 0", fontSize: 14, fontWeight: 800, cursor: "pointer" }}
            >
              + Ajouter à mon batch cooking de la semaine
            </button>
          )}
          </div>
        ))}
      </div>

      {filtrees.length === 0 && (
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 13 }}>{enRecherche ? "Aucune recette ne correspond : essaie un autre mot." : "Aucune recette ici pour l'instant."}</p>
      )}

      {ouverte !== null && filtrees.length > 0 && (
        <LecteurPages
          titre={enRecherche ? `Recherche « ${recherche.trim()} »` : [TTL_RECETTE_CATEGORIE_LABELS[categorie], avecGout && gout !== "tout" ? TTL_RECETTE_GOUT_LABELS[gout] : null, calories !== "toutes" ? `${calories} kcal` : null].filter(Boolean).join(" · ")}
          libelle="Recette"
          pages={filtrees.map((r) => r.photo_url)}
          depart={Math.min(ouverte, filtrees.length - 1)}
          onClose={() => setOuverte(null)}
          action={ajout ? { label: "+ Ajouter à mon batch cooking de la semaine", onClick: (i) => { const r = filtrees[i]; setOuverte(null); if (r) onChoisir?.(r); } } : undefined}
        />
      )}
    </div>
  );
}


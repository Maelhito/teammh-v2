"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ttlColors, ttlHeaderGradient } from "@/lib/ttl-theme";
import {
  BORNES, INTENSITES, JOURNEES, OBJECTIFS_CALORIES, SEANCES_MAX, lireFrequence,
  type CalculEnregistre, type PreRemplissage, type IntensiteId, type JourneeId, type ObjectifCaloriesId, type ResultatCalcul,
} from "@/lib/calories";


function nombre(s: string): number | null {
  const n = Number(s.replace(",", ".").trim());
  return s.trim() && Number.isFinite(n) ? n : null;
}

function kcal(n: number) {
  return `${n.toLocaleString("fr-FR")} kcal`;
}

interface Props {
  /** Dernier calcul enregistré : on affiche directement son résultat. */
  initial: CalculEnregistre | null;
  preRemplissage: PreRemplissage;
  /** Apports pour lesquels un plan est en ligne (bouton « Voir mon plan »). */
  plans?: number[];
  /** Appelé après un calcul enregistré. */
  onEnregistre?: (calcul: CalculEnregistre) => void;
  /** Bouton « Voir mon plan » (uniquement depuis l'onglet Alimentation). */
  onVoirPlan?: (calories: number) => void;
}

/**
 * Calculateur d'apport journalier : le devoir du module 3, et l'outil pour
 * recalculer depuis l'onglet Alimentation ou le profil.
 */
export default function CalculateurCalories({ initial, preRemplissage, plans, onEnregistre, onVoirPlan }: Props) {
  const router = useRouter();
  const depart = initial?.reponses;
  const [age, setAge] = useState(String(depart?.age ?? preRemplissage.age ?? ""));
  const [taille, setTaille] = useState(String(depart?.taille ?? preRemplissage.taille ?? ""));
  // La dernière mesure du poids passe avant celui d'un ancien calcul.
  const [poids, setPoids] = useState(String(preRemplissage.poids ?? depart?.poids ?? ""));
  const [journee, setJournee] = useState<JourneeId | null>(depart?.journee ?? null);
  const [frequence, setFrequence] = useState<number | null>(depart ? lireFrequence(depart.frequence) : null);
  const [intensite, setIntensite] = useState<IntensiteId | null>(depart?.intensite ?? null);
  const [objectif, setObjectif] = useState<ObjectifCaloriesId | null>(depart?.objectif ?? null);
  const [calcul, setCalcul] = useState<CalculEnregistre | null>(initial);
  const [enModification, setEnModification] = useState(!initial);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const haut = useRef<HTMLDivElement>(null);

  // Résultat ou retour au formulaire : on remonte en haut du calculateur.
  useEffect(() => {
    haut.current?.scrollIntoView({ block: "start" });
  }, [enModification]);

  async function calculer() {
    const sansSport = frequence === 0;
    // Vérifications simples ici ; le serveur refait toutes les vérifications et le calcul.
    if (nombre(age) == null) return setErreur("Indique ton âge.");
    if (nombre(taille) == null) return setErreur("Indique ta taille.");
    if (nombre(poids) == null) return setErreur("Indique ton poids.");
    if (!journee) return setErreur("Choisis comment se passe ta journée de travail.");
    if (frequence == null) return setErreur("Coche ta fréquence d'exercice actuelle.");
    if (!sansSport && !intensite) return setErreur("Décris ton entraînement : léger ou modéré.");
    if (!objectif) return setErreur("Choisis ton objectif.");
    setErreur(null);
    setEnvoi(true);
    try {
      const res = await fetch("/api/ttl/calories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reponses: { age: nombre(age), taille: nombre(taille), poids: nombre(poids), journee, frequence, intensite: sansSport ? null : intensite, objectif },
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErreur(d.error ?? "Ton calcul n'a pas été enregistré, réessaie.");
        return;
      }
      const nouveau: CalculEnregistre = { reponses: d.reponses, resultat: d.resultat, updated_at: new Date().toISOString() };
      setCalcul(nouveau);
      setEnModification(false);
      onEnregistre?.(nouveau);
      router.refresh();
    } catch {
      setErreur("Erreur réseau : ton calcul n'a pas été enregistré, réessaie.");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div ref={haut} style={{ scrollMarginTop: 80 }}>
      {calcul && !enModification ? (
        <Resultat
          calcul={calcul}
          plans={plans}
          onVoirPlan={onVoirPlan}
          onModifier={() => setEnModification(true)}
        />
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <Bloc titre="Toi">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 8 }}>
              <Champ label="Âge" unite={BORNES.age.unite} valeur={age} onChange={setAge} exemple="35" />
              <Champ label="Taille" unite={BORNES.taille.unite} valeur={taille} onChange={setTaille} exemple="165" />
              <Champ label="Poids" unite={BORNES.poids.unite} valeur={poids} onChange={setPoids} exemple="70" decimal />
            </div>
          </Bloc>

          <Bloc titre="Comment se passe ta journée de travail ?">
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              {JOURNEES.map((j) => (
                <Choix
                  key={j.id}
                  actif={journee === j.id}
                  titre={j.label}
                  badge={j.recommande ? "★ Recommandé" : undefined}
                  detail={j.detail}
                  aDroite={j.pas}
                  onClick={() => { setJournee(j.id); setErreur(null); }}
                />
              ))}
            </div>
          </Bloc>

          <Bloc titre="Quelle est ta fréquence d'exercice actuelle ?">
            <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12.5, margin: "-4px 0 10px", lineHeight: 1.4 }}>
              Nombre de séances par semaine. Une séance = 45 minutes de renforcement musculaire, ou d&apos;un autre sport (vélo, natation…).
            </p>
            <div style={{ display: "grid", gridTemplateColumns: `repeat(${SEANCES_MAX + 1}, 1fr)`, gap: 6 }}>
              {Array.from({ length: SEANCES_MAX + 1 }, (_, n) => (
                <Case key={n} actif={frequence === n} onClick={() => { setFrequence(n); setErreur(null); }}>{n}</Case>
              ))}
            </div>
            <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 12, margin: "10px 0 0", lineHeight: 1.4 }}>
              * La marche ne compte pas comme exercice : elle est déjà prise en compte dans ta journée, au-dessus.
            </p>
          </Bloc>

          {frequence != null && frequence > 0 && (
            <Bloc titre="Décris ton entraînement">
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {INTENSITES.map((i) => (
                  <Choix key={i.id} actif={intensite === i.id} titre={i.label} detail={i.detail} petit={i.petit ?? undefined} onClick={() => { setIntensite(i.id); setErreur(null); }} />
                ))}
              </div>
            </Bloc>
          )}

          <Bloc titre="Ton objectif">
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {OBJECTIFS_CALORIES.map((o) => (
                <Choix key={o.id} actif={objectif === o.id} titre={o.label} onClick={() => { setObjectif(o.id); setErreur(null); }} />
              ))}
            </div>
          </Bloc>

          {erreur && (
            <p className="font-body" role="alert" style={{ color: ttlColors.error, fontSize: 13.5, fontWeight: 600, margin: 0 }}>{erreur}</p>
          )}

          <button
            onClick={calculer}
            disabled={envoi}
            className="font-body"
            style={{ width: "100%", background: envoi ? ttlColors.muted : ttlColors.red, color: "#fff", border: "none", borderRadius: 14, padding: "16px 0", fontSize: 16, fontWeight: 800, cursor: envoi ? "wait" : "pointer" }}
          >
            {envoi ? "Calcul en cours…" : "Calculer mon apport journalier"}
          </button>
          {calcul && (
            <button onClick={() => setEnModification(false)} className="font-body" style={{ background: "none", border: "none", color: ttlColors.muted, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}>
              Annuler et revoir mon dernier calcul
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** Le plus petit et le plus grand plan en ligne, pour signaler un apport hors gamme. */
function horsGamme(apport: number, plans: number[] | undefined): "sous" | "au-dessus" | null {
  if (!plans?.length) return null;
  const min = Math.min(...plans), max = Math.max(...plans);
  if (apport < min - 50) return "sous";
  if (apport > max + 50) return "au-dessus";
  return null;
}

function Resultat({ calcul, plans, onVoirPlan, onModifier }: { calcul: CalculEnregistre; plans?: number[]; onVoirPlan?: (c: number) => void; onModifier: () => void }) {
  const r: ResultatCalcul = calcul.resultat;
  const perte = calcul.reponses.objectif === "perte";
  const pour = perte ? "pour perdre du poids" : "pour maintenir ton poids";
  const seances = lireFrequence(calcul.reponses.frequence);
  const actuelle = seances == null ? null : seances <= 1 ? "peu" : seances <= 3 ? "regulier" : null;
  const memePlan = r.planPeuDeSport === r.planSportRegulier;
  const ecart = horsGamme(r.sportRegulier, plans) ?? horsGamme(r.peuDeSport, plans);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, padding: "14px 16px" }}>
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12.5, margin: 0 }}>Ton métabolisme de base</p>
        <p className="font-body" style={{ color: ttlColors.text, fontSize: 24, fontWeight: 800, margin: "2px 0 0" }}>{kcal(r.metabolismeBase)}</p>
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12.5, margin: "2px 0 0" }}>Ce que ton corps brûle au repos, sans bouger.</p>
      </div>

      <div style={{ background: ttlHeaderGradient, borderRadius: 18, padding: "18px 18px", boxShadow: "0 10px 30px rgba(178,34,34,0.3)" }}>
        <p className="font-body" style={{ color: "rgba(255,255,255,0.8)", fontSize: 11.5, fontWeight: 700, letterSpacing: "0.06em", margin: 0 }}>
          TON PLAN CONSEILLÉ {pour.toUpperCase()}
        </p>
        <p className="font-body" style={{ color: "#fff", fontSize: 15, fontWeight: 600, margin: "10px 0 0" }}>
          Avec 2 à 3 séances de sport par semaine
          {actuelle === "regulier" && <Pastille>ta situation actuelle</Pastille>}
        </p>
        <p className="font-body" style={{ color: "#fff", fontSize: 38, fontWeight: 800, margin: "2px 0 0", lineHeight: 1.05 }}>Plan {kcal(r.planSportRegulier)}</p>
        <p className="font-body" style={{ color: "rgba(255,255,255,0.92)", fontSize: 13.5, margin: "6px 0 0" }}>
          Ton objectif calorique exact : <strong>{kcal(r.sportRegulier)}</strong>
        </p>
        <p className="font-body" style={{ color: "rgba(255,255,255,0.85)", fontSize: 12.5, margin: "8px 0 0", lineHeight: 1.45 }}>
          Suis ton plan alimentaire le mieux possible : c&apos;est lui qui te fait atteindre ton objectif.
        </p>
      </div>

      <div style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, padding: "14px 16px" }}>
        <p className="font-body" style={{ color: ttlColors.text, fontSize: 14, fontWeight: 600, margin: 0 }}>
          Avec 0 à 1 séance de sport par semaine
          {actuelle === "peu" && <Pastille clair>ta situation actuelle</Pastille>}
        </p>
        {/* Le plan n'est écrit que s'il change : le même plan des deux côtés n'apprend rien. */}
        {!memePlan && (
          <p className="font-body" style={{ color: ttlColors.text, fontSize: 24, fontWeight: 800, margin: "2px 0 0" }}>Plan {kcal(r.planPeuDeSport)}</p>
        )}
        <p className="font-body" style={{ color: memePlan ? ttlColors.text : ttlColors.muted, fontSize: memePlan ? 15 : 13, fontWeight: memePlan ? 700 : 400, margin: "4px 0 0" }}>
          Ton objectif calorique exact : {kcal(r.peuDeSport)}
        </p>
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12.5, margin: "2px 0 0" }}>
          À suivre une semaine où tu ne peux pas t&apos;entraîner (blessure, imprévu…).
        </p>
      </div>

      <div className="font-body" style={{ background: "rgba(178,34,34,0.08)", border: "1px solid rgba(178,34,34,0.35)", borderRadius: 14, padding: "12px 14px", color: ttlColors.text, fontSize: 13, lineHeight: 1.5 }}>
        <strong>⚠️ Attention :</strong> cet objectif calorique est à recalculer tous les mois, selon que tu souhaites
        continuer à perdre du poids ou être dans une phase de maintien.
      </div>

      {ecart === "sous" && (
        <Note>Ton objectif est sous le plus petit plan alimentaire. Prends le plan {kcal(Math.min(...(plans ?? [r.planSportRegulier])))} et parles-en à ton coach.</Note>
      )}
      {ecart === "au-dessus" && (
        <Note>Ton objectif dépasse le plus grand plan alimentaire. Prends le plan {kcal(Math.max(...(plans ?? [r.planSportRegulier])))}, ajoute une collation et parles-en à ton coach.</Note>
      )}

      {onVoirPlan && plans?.includes(r.planSportRegulier) && (
        <button
          onClick={() => onVoirPlan(r.planSportRegulier)}
          className="font-body"
          style={{ width: "100%", background: ttlColors.red, color: "#fff", border: "none", borderRadius: 14, padding: "16px 0", fontSize: 16, fontWeight: 800, cursor: "pointer" }}
        >
          Voir mon plan {kcal(r.planSportRegulier)} →
        </button>
      )}
      <button
        onClick={onModifier}
        className="font-body"
        style={{ width: "100%", background: "transparent", color: ttlColors.text, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 14, padding: "14px 0", fontSize: 14, fontWeight: 700, cursor: "pointer" }}
      >
        Refaire mon calcul
      </button>

      <Methode />
    </div>
  );
}

function Methode() {
  const [ouverte, setOuverte] = useState(false);
  return (
    <div>
      <button onClick={() => setOuverte((o) => !o)} className="font-body" style={{ display: "block", margin: "0 auto", background: "none", border: "none", color: ttlColors.muted, fontSize: 13, textDecoration: "underline", cursor: "pointer" }}>
        Comment c&apos;est calculé ?
      </button>
      {ouverte && (
        <div className="font-body" style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, padding: "14px 16px", marginTop: 10, color: ttlColors.textSoft, fontSize: 12.5, lineHeight: 1.55 }}>
          <p style={{ margin: "0 0 6px" }}><strong>1.</strong> Ton métabolisme de base avec la formule de Mifflin-St Jeor, la plus fiable aujourd&apos;hui : 10 × poids + 6,25 × taille − 5 × âge − 161.</p>
          <p style={{ margin: "0 0 6px" }}><strong>2.</strong> Multiplié selon ta journée de travail (de 1,2 pour sédentaire à 1,5 pour active).</p>
          <p style={{ margin: "0 0 6px" }}><strong>3.</strong> Plus les calories de tes séances de 45 minutes, selon leur intensité.</p>
          <p style={{ margin: "0 0 6px" }}><strong>4.</strong> Pour perdre du poids : −15 %, sans jamais descendre sous ton métabolisme de base.</p>
          <p style={{ margin: 0 }}><strong>5.</strong> Ton plan est le plus proche de ton objectif : jusqu&apos;à 49 kcal au-dessus d&apos;un plan, tu restes sur ce plan ; à partir de 50, tu prends le plan du dessus.</p>
        </div>
      )}
    </div>
  );
}

function Bloc({ titre, children }: { titre: string; children: React.ReactNode }) {
  return (
    <div style={{ background: ttlColors.surface, border: `1px solid ${ttlColors.surfaceBorder}`, borderRadius: 16, padding: "14px 14px 16px" }}>
      <p className="font-body" style={{ color: ttlColors.text, fontSize: 14.5, fontWeight: 800, margin: "0 0 10px" }}>{titre}</p>
      {children}
    </div>
  );
}

function Champ({ label, unite, valeur, onChange, exemple, decimal }: { label: string; unite: string; valeur: string; onChange: (v: string) => void; exemple: string; decimal?: boolean }) {
  return (
    <label style={{ display: "block", background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 12, padding: "10px 10px 8px" }}>
      <span className="font-body" style={{ display: "block", color: ttlColors.muted, fontSize: 11.5, fontWeight: 600 }}>{label}</span>
      <span style={{ display: "flex", alignItems: "baseline", gap: 4 }}>
        <input
          type="text"
          inputMode={decimal ? "decimal" : "numeric"}
          value={valeur}
          placeholder={exemple}
          onChange={(e) => onChange(e.target.value)}
          className="font-body"
          // 16 px minimum : en dessous, Safari zoome toute la page au toucher du champ.
          style={{ width: "100%", minWidth: 0, background: "transparent", border: "none", outline: "none", color: ttlColors.text, fontSize: 20, fontWeight: 800, padding: "2px 0" }}
        />
        <span className="font-body" style={{ color: ttlColors.muted, fontSize: 12 }}>{unite}</span>
      </span>
    </label>
  );
}

function Choix({ actif, titre, badge, detail, petit, aDroite, onClick }: {
  actif: boolean; titre: string; badge?: string; detail?: string; petit?: string; aDroite?: string; onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      aria-pressed={actif}
      className="font-body"
      style={{
        display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left",
        cursor: "pointer",
        background: actif ? "rgba(178,34,34,0.12)" : ttlColors.card,
        border: `1.5px solid ${actif ? ttlColors.red : ttlColors.cardBorder}`,
        borderRadius: 14, padding: "11px 12px",
      }}
    >
      <span style={{ width: 20, height: 20, borderRadius: "50%", flexShrink: 0, border: `2px solid ${actif ? ttlColors.red : ttlColors.muted}`, display: "flex", alignItems: "center", justifyContent: "center" }}>
        {actif && <span style={{ width: 10, height: 10, borderRadius: "50%", background: ttlColors.red }} />}
      </span>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "block", color: ttlColors.text, fontSize: 14.5, fontWeight: 700 }}>
          {titre}
          {badge && <span style={{ marginLeft: 6, color: ttlColors.redBright, fontSize: 11.5, fontWeight: 700, whiteSpace: "nowrap" }}>{badge}</span>}
        </span>
        {detail && <span style={{ display: "block", color: ttlColors.muted, fontSize: 12.5, marginTop: 2, lineHeight: 1.35 }}>{detail}</span>}
        {petit && <span style={{ display: "block", color: ttlColors.redBright, fontSize: 11, fontWeight: 600, marginTop: 2 }}>{petit}</span>}
      </span>
      {aDroite && (
        <span style={{ flexShrink: 0, width: 78, textAlign: "right", color: ttlColors.textSoft, fontSize: 11.5, fontWeight: 700, lineHeight: 1.25 }}>👟 {aDroite}</span>
      )}
    </button>
  );
}

/** Une case de la ligne 0 à 7 (fréquence d'exercice). */
function Case({ actif, onClick, children }: { actif: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      aria-pressed={actif}
      className="font-body"
      style={{
        height: 42, borderRadius: 10, cursor: "pointer", fontSize: 16, fontWeight: 800,
        background: actif ? ttlColors.red : ttlColors.card,
        color: actif ? "#fff" : ttlColors.text,
        border: `1.5px solid ${actif ? ttlColors.red : ttlColors.cardBorder}`,
      }}
    >
      {children}
    </button>
  );
}

function Pastille({ children, clair }: { children: React.ReactNode; clair?: boolean }) {
  return (
    <span style={{ display: "inline-block", marginLeft: 8, verticalAlign: "middle", fontSize: 10.5, fontWeight: 700, padding: "2px 8px", borderRadius: 20, background: clair ? "rgba(178,34,34,0.12)" : "rgba(255,255,255,0.22)", color: clair ? ttlColors.redBright : "#fff" }}>
      {children}
    </span>
  );
}

function Note({ children }: { children: React.ReactNode }) {
  return (
    <p className="font-body" style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 12, padding: "10px 14px", color: ttlColors.textSoft, fontSize: 13, lineHeight: 1.45, margin: 0 }}>
      {children}
    </p>
  );
}

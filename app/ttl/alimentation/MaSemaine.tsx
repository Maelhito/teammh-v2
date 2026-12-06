"use client";

import { useState } from "react";
import { ttlColors } from "@/lib/ttl-theme";
import type { TtlRecette } from "@/lib/ttl";
import {
  CRENEAUX, ECART_MAX, JOURS, JOURS_COURTS, MODELES, REPAS_MIN,
  bilanJour, convertirSemaine, creneauDe, groupeDuJour, joursDuGroupe, modeleDe, repasMax, trierCreneaux,
  type BatchCooking, type BilanJour, type CreneauId, type ModeleId,
} from "@/lib/batch-cooking";
import PleinEcran from "./PleinEcran";
import PhotoPlat from "./PhotoPlat";
import ListeCourses from "./ListeCourses";

/** Couleur de chaque menu (groupe de jours) : rouge plein, rouge clair, contour. */
const TEINTES = [ttlColors.red, "rgba(178,34,34,0.45)", "rgba(178,34,34,0.18)"];

function kcal(n: number) {
  return `${n.toLocaleString("fr-FR")} kcal`;
}

interface Props {
  recettes: TtlRecette[];
  batch: BatchCooking | null;
  /** Son plan conseillé (module 3), ou null si elle n'a pas fait son calcul. */
  plan: number | null;
  objectif: "perte" | "maintien" | null;
  enregistrer: (b: BatchCooking) => Promise<boolean>;
  /** Jour ouvert (0 = lundi), piloté par l'onglet pour revenir après un ajout. */
  jourOuvert: number | null;
  setJourOuvert: (j: number | null) => void;
  /** « Ajouter la recette de ton petit-déj » : part vers l'onglet Recettes. */
  onAjouter: (jour: number, creneau: CreneauId) => void;
  onVoirRecette: (r: TtlRecette) => void;
  onCalculer: () => void;
}

/** Onglet « Ma semaine » : le batch cooking de la semaine. */
export default function MaSemaine({ recettes, batch, plan, objectif, enregistrer, jourOuvert, setJourOuvert, onAjouter, onVoirRecette, onCalculer }: Props) {
  const [reglages, setReglages] = useState(false);
  const [confirmation, setConfirmation] = useState(false);
  const [courses, setCourses] = useState(false);
  const parId = new Map(recettes.map((r) => [r.id, r]));

  if (!batch) {
    return (
      <div>
        <p className="font-body" style={{ color: ttlColors.text, fontSize: 18, fontWeight: 800, margin: "0 0 4px" }}>Ton batch cooking de la semaine</p>
        <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 13, margin: "0 0 16px", lineHeight: 1.45 }}>
          Tu cuisines en une fois pour plusieurs jours. Commence par choisir ton modèle et les repas que tu manges.
        </p>
        <Reglages plan={plan} enregistrer={enregistrer} />
      </div>
    );
  }

  const modele = modeleDe(batch.modele);
  const semaineVide = Object.values(batch.semaine).every((menu) => !menu || Object.keys(menu).length === 0);

  return (
    <div>
      {/* Nouvelle semaine : on retire toutes les recettes, le modèle et les repas restent. */}
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 12 }}>
        <p className="font-body" style={{ color: ttlColors.text, fontSize: 17, fontWeight: 800, margin: 0 }}>Ma semaine de batch cooking</p>
        {!semaineVide && !confirmation && (
          <button
            onClick={() => setConfirmation(true)}
            className="font-body"
            style={{ flexShrink: 0, background: ttlColors.red, color: "#fff", border: "none", borderRadius: 20, padding: "8px 12px", fontSize: 12.5, fontWeight: 800, cursor: "pointer" }}
          >
            ↻ Nouvelle semaine
          </button>
        )}
      </div>
      {confirmation && (
        <div style={{ background: "rgba(178,34,34,0.1)", border: `1.5px solid ${ttlColors.red}`, borderRadius: 16, padding: "14px 16px", marginBottom: 12 }}>
          <p className="font-body" style={{ color: ttlColors.text, fontSize: 14.5, fontWeight: 800, margin: 0 }}>Refaire ma semaine ?</p>
          <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 13, margin: "4px 0 12px", lineHeight: 1.45 }}>
            Toutes tes recettes de la semaine sont retirées, et tu choisis celles de ta nouvelle semaine. Ton modèle {batch.modele} et tes repas restent les mêmes.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.4fr", gap: 8 }}>
            <button onClick={() => setConfirmation(false)} className="font-body" style={{ background: "transparent", color: ttlColors.text, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 12, padding: "12px 0", fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
              Annuler
            </button>
            <button
              onClick={async () => { const ok = await enregistrer({ ...batch, semaine: {} }); if (ok) setConfirmation(false); }}
              className="font-body"
              style={{ background: ttlColors.red, color: "#fff", border: "none", borderRadius: 12, padding: "12px 0", fontSize: 14, fontWeight: 800, cursor: "pointer" }}
            >
              Oui, nouvelle semaine
            </button>
          </div>
        </div>
      )}
      {!semaineVide && (
        <button
          onClick={() => setCourses(true)}
          className="font-body"
          style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", cursor: "pointer", background: ttlColors.card, border: `1.5px solid ${ttlColors.red}`, borderRadius: 16, padding: "12px 14px", marginBottom: 12 }}
        >
          <span style={{ fontSize: 26 }}>🛒</span>
          <span style={{ flex: 1, minWidth: 0 }}>
            <span style={{ display: "block", color: ttlColors.text, fontSize: 15, fontWeight: 800 }}>Ma liste de courses</span>
            <span style={{ display: "block", color: ttlColors.muted, fontSize: 12.5, marginTop: 1 }}>Tout ce qu&apos;il faut acheter pour ta semaine</span>
          </span>
          <span style={{ color: ttlColors.redBright, fontSize: 22, fontWeight: 700 }}>›</span>
        </button>
      )}
      {courses && <ListeCourses onClose={() => setCourses(false)} />}
      {semaineVide && (
        <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 13, margin: "-4px 0 12px", lineHeight: 1.45 }}>
          Touche un jour pour choisir tes recettes : elles restent enregistrées jusqu&apos;à ta prochaine nouvelle semaine.
        </p>
      )}

      <div style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, padding: "12px 14px", marginBottom: 12 }}>
        {plan != null ? (
          <>
            <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12, margin: 0 }}>Ton plan conseillé</p>
            <p className="font-body" style={{ color: ttlColors.text, fontSize: 17, fontWeight: 800, margin: "1px 0 0" }}>{kcal(plan)} par jour</p>
            <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 12, margin: "3px 0 0", lineHeight: 1.4 }}>
              Chaque journée doit tomber sur ton plan, à {ECART_MAX} kcal près.
            </p>
          </>
        ) : (
          <button onClick={onCalculer} className="font-body" style={{ display: "block", width: "100%", textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer" }}>
            <span style={{ display: "block", color: ttlColors.text, fontSize: 14, fontWeight: 700 }}>Calcule ton apport journalier</span>
            <span style={{ display: "block", color: ttlColors.muted, fontSize: 12.5, marginTop: 2 }}>Pour vérifier que tes journées collent à ton plan ›</span>
          </button>
        )}
      </div>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 12.5, margin: 0 }}>
          Modèle <strong style={{ color: ttlColors.text }}>{batch.modele}</strong> · {batch.creneaux.length} repas par jour
        </p>
        <button onClick={() => setReglages(true)} className="font-body" style={{ background: "none", border: "none", color: ttlColors.redBright, fontSize: 12.5, fontWeight: 700, cursor: "pointer", padding: 0 }}>
          Modifier
        </button>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {modele.groupes.map((jours, g) => (
          <div key={g} style={{ display: "flex", gap: 8 }}>
            {/* Le trait de couleur relie les jours qui mangent le même menu. */}
            <div style={{ width: 4, borderRadius: 4, background: TEINTES[g], flexShrink: 0 }} />
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              {jours.map((j) => (
                <LigneJour
                  key={j}
                  jour={j}
                  groupe={g}
                  batch={batch}
                  bilan={bilanJour(batch, g, parId, plan)}
                  parId={parId}
                  onClick={() => setJourOuvert(j)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {jourOuvert != null && (
        <Journee
          jour={jourOuvert}
          batch={batch}
          parId={parId}
          plan={plan}
          objectif={objectif}
          enregistrer={enregistrer}
          onAjouter={(c) => onAjouter(jourOuvert, c)}
          onVoirRecette={onVoirRecette}
          onClose={() => setJourOuvert(null)}
        />
      )}

      {reglages && (
        <PleinEcran titre="Mon modèle de batch cooking" onClose={() => setReglages(false)}>
          <Reglages plan={plan} batch={batch} enregistrer={async (b) => { const ok = await enregistrer(b); if (ok) setReglages(false); return ok; }} />
        </PleinEcran>
      )}
    </div>
  );
}

function LigneJour({ jour, groupe, batch, bilan, parId, onClick }: {
  jour: number; groupe: number; batch: BatchCooking; bilan: BilanJour; parId: Map<string, TtlRecette>; onClick: () => void;
}) {
  const menu = batch.semaine[String(groupe)] ?? {};
  const alerte = bilan.verdict === "trop" || bilan.verdict === "pas_assez";
  return (
    <button
      onClick={onClick}
      className="font-body"
      style={{ display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left", cursor: "pointer", background: ttlColors.card, border: `1px solid ${alerte ? ttlColors.red : ttlColors.cardBorder}`, borderRadius: 14, padding: "10px 12px" }}
    >
      <span style={{ width: 74, flexShrink: 0 }}>
        <span style={{ display: "block", color: ttlColors.text, fontSize: 14.5, fontWeight: 800 }}>{JOURS[jour]}</span>
        <span style={{ display: "block", color: ttlColors.muted, fontSize: 11 }}>Menu {groupe + 1}</span>
      </span>
      <span style={{ flex: 1, minWidth: 0, display: "flex", gap: 4 }}>
        {batch.creneaux.map((c) => {
          const r = menu[c] ? parId.get(menu[c]!) : undefined;
          return <Bulle key={c} recette={r} emoji={creneauDe(c).emoji} />;
        })}
      </span>
      <span style={{ flexShrink: 0, textAlign: "right", minWidth: 62 }}>
        {bilan.complet || bilan.total > 0 ? (
          <span style={{ display: "block", color: alerte ? ttlColors.redBright : ttlColors.text, fontSize: 12.5, fontWeight: 800 }}>
            {alerte ? "⚠️ " : bilan.verdict === "ok" ? "✓ " : ""}{bilan.total.toLocaleString("fr-FR")}
          </span>
        ) : null}
        <span style={{ display: "block", color: ttlColors.muted, fontSize: 10.5 }}>
          {bilan.complet ? "kcal" : `${bilan.manquants} à choisir`}
        </span>
      </span>
    </button>
  );
}

/** Petite bulle ronde : la photo de la recette, ou l'emoji du repas encore vide. */
function Bulle({ recette, emoji, taille = 34 }: { recette?: TtlRecette; emoji: string; taille?: number }) {
  return recette ? (
    <PhotoPlat recette={recette} style={{ width: taille, height: taille, borderRadius: "50%", border: `1.5px solid ${ttlColors.cardBorder}` }} />
  ) : (
    <span style={{ width: taille, height: taille, borderRadius: "50%", border: `1.5px dashed ${ttlColors.muted}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: taille * 0.42, opacity: 0.7, flexShrink: 0 }}>
      {emoji}
    </span>
  );
}

function Journee({ jour, batch, parId, plan, objectif, enregistrer, onAjouter, onVoirRecette, onClose }: {
  jour: number; batch: BatchCooking; parId: Map<string, TtlRecette>; plan: number | null; objectif: "perte" | "maintien" | null;
  enregistrer: (b: BatchCooking) => Promise<boolean>; onAjouter: (c: CreneauId) => void; onVoirRecette: (r: TtlRecette) => void; onClose: () => void;
}) {
  const groupe = groupeDuJour(batch.modele, jour);
  const menu = batch.semaine[String(groupe)] ?? {};
  const bilan = bilanJour(batch, groupe, parId, plan);
  const nbJours = modeleDe(batch.modele).groupes[groupe].length;

  function retirer(c: CreneauId) {
    const nouveauMenu = { ...menu };
    delete nouveauMenu[c];
    enregistrer({ ...batch, semaine: { ...batch.semaine, [String(groupe)]: nouveauMenu } });
  }

  return (
    <PleinEcran titre={JOURS[jour]} onClose={onClose}>
      <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 13, margin: "0 0 14px", lineHeight: 1.45 }}>
        Menu {groupe + 1} : le même le {joursDuGroupe(batch.modele, groupe)}.
        {nbJours > 1 && <> Une recette choisie ici remplit ces {nbJours} jours.</>}
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {batch.creneaux.map((c) => {
          const k = creneauDe(c);
          const r = menu[c] ? parId.get(menu[c]!) : undefined;
          return r ? (
            <div key={c} style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, padding: 10, display: "flex", alignItems: "center", gap: 12 }}>
              <button onClick={() => onVoirRecette(r)} aria-label={`Voir ${r.titre}`} style={{ padding: 0, border: "none", background: "none", cursor: "zoom-in", flexShrink: 0 }}>
                <PhotoPlat recette={r} zoom={280} style={{ width: 64, height: 64, borderRadius: 12 }} />
              </button>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p className="font-body" style={{ color: ttlColors.redBright, fontSize: 11, fontWeight: 700, margin: 0 }}>{k.emoji} {k.label.toUpperCase()}</p>
                <p className="font-body" style={{ color: ttlColors.text, fontSize: 13.5, fontWeight: 700, margin: "2px 0 0", lineHeight: 1.25 }}>{r.titre}</p>
                <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12, margin: "2px 0 0" }}>
                  {r.calories != null ? kcal(r.calories) : ""}
                  {" · "}
                  <button onClick={() => onAjouter(c)} className="font-body" style={{ background: "none", border: "none", padding: 0, color: ttlColors.redBright, fontSize: 12, fontWeight: 700, cursor: "pointer" }}>Changer</button>
                </p>
              </div>
              <button onClick={() => retirer(c)} aria-label="Retirer" style={{ width: 34, height: 34, borderRadius: "50%", border: "none", background: ttlColors.control, color: ttlColors.text, fontSize: 14, cursor: "pointer", flexShrink: 0 }}>✕</button>
            </div>
          ) : (
            <button
              key={c}
              onClick={() => onAjouter(c)}
              className="font-body"
              style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", cursor: "pointer", background: "transparent", border: `1.5px dashed ${ttlColors.red}`, borderRadius: 16, padding: "16px 14px" }}
            >
              <span style={{ fontSize: 24 }}>{k.emoji}</span>
              <span style={{ flex: 1 }}>
                <span style={{ display: "block", color: ttlColors.muted, fontSize: 11, fontWeight: 700 }}>{k.label.toUpperCase()}</span>
                <span style={{ display: "block", color: ttlColors.text, fontSize: 14, fontWeight: 700, marginTop: 1 }}>+ Ajouter la recette de {k.court}</span>
              </span>
            </button>
          );
        })}
      </div>

      <BilanCarte bilan={bilan} plan={plan} objectif={objectif} />
    </PleinEcran>
  );
}

function BilanCarte({ bilan, plan, objectif }: { bilan: BilanJour; plan: number | null; objectif: "perte" | "maintien" | null }) {
  const alerte = bilan.verdict === "trop" || bilan.verdict === "pas_assez";
  const pour = objectif === "maintien" ? "pour maintenir ton poids" : "pour perdre du poids";
  const remplissage = plan ? Math.min(100, (bilan.total / plan) * 100) : 0;
  return (
    <div style={{ marginTop: 16, background: alerte ? "rgba(178,34,34,0.1)" : ttlColors.card, border: `1.5px solid ${alerte ? ttlColors.red : ttlColors.cardBorder}`, borderRadius: 16, padding: "14px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <p className="font-body" style={{ color: ttlColors.text, fontSize: 14, fontWeight: 700, margin: 0 }}>Ta journée</p>
        <p className="font-body" style={{ color: ttlColors.text, fontSize: 18, fontWeight: 800, margin: 0 }}>
          {kcal(bilan.total)}
          {plan != null && <span style={{ color: ttlColors.muted, fontSize: 12.5, fontWeight: 600 }}> / {kcal(plan)}</span>}
        </p>
      </div>
      {plan != null && (
        <div style={{ height: 8, borderRadius: 8, background: ttlColors.veil, marginTop: 8, overflow: "hidden" }}>
          <div style={{ width: `${remplissage}%`, height: "100%", background: ttlColors.red, borderRadius: 8 }} />
        </div>
      )}
      <p className="font-body" style={{ color: alerte ? ttlColors.text : ttlColors.textSoft, fontSize: 13, margin: "10px 0 0", lineHeight: 1.45 }}>
        {plan == null
          ? "Calcule ton apport journalier (onglet Plans alimentaires) pour vérifier ta journée."
          : bilan.verdict === "ok"
            ? "✓ Ta journée colle à ton plan conseillé."
            : alerte
              ? <><strong>⚠️ Attention :</strong> ta journée fait {kcal(bilan.total)} pour un plan à {kcal(plan)}. Tu ne rentres pas dans tes macros {pour}. Change une recette pour revenir à {ECART_MAX} kcal près de ton plan.</>
              : <>Il te reste <strong>{kcal(Math.max(0, plan - bilan.total))}</strong> à répartir sur {bilan.manquants} repas.</>}
      </p>
    </div>
  );
}

/** Choix du modèle de batch cooking et des repas : au départ, ou en touchant « Modifier ». */
function Reglages({ plan, batch, enregistrer }: { plan: number | null; batch?: BatchCooking; enregistrer: (b: BatchCooking) => Promise<boolean> }) {
  const [modele, setModele] = useState<ModeleId | null>(batch?.modele ?? null);
  const [creneaux, setCreneaux] = useState<CreneauId[]>(batch?.creneaux ?? []);
  const [erreur, setErreur] = useState<string | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const max = repasMax(plan);

  function basculer(c: CreneauId) {
    setErreur(null);
    setCreneaux((l) => (l.includes(c) ? l.filter((x) => x !== c) : l.length >= max ? l : trierCreneaux([...l, c])));
  }

  async function valider() {
    if (!modele) return setErreur("Choisis ton modèle de batch cooking.");
    if (creneaux.length < REPAS_MIN) return setErreur(`Choisis au moins ${REPAS_MIN} repas.`);
    if (creneaux.length > max) return setErreur(`${max} repas au maximum avec ton plan : décoche-en ${creneaux.length - max}.`);
    setEnvoi(true);
    const semaine = batch ? convertirSemaine(batch.semaine, batch.modele, modele) : {};
    const ok = await enregistrer({ modele, creneaux, semaine });
    setEnvoi(false);
    if (!ok) setErreur("Ton choix n'a pas été enregistré, réessaie.");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ background: ttlColors.surface, border: `1px solid ${ttlColors.surfaceBorder}`, borderRadius: 16, padding: "14px 14px 16px" }}>
        <p className="font-body" style={{ color: ttlColors.text, fontSize: 14.5, fontWeight: 800, margin: "0 0 4px" }}>1. Ton modèle de batch cooking</p>
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12.5, margin: "0 0 10px", lineHeight: 1.4 }}>Les jours d&apos;une même couleur mangent le même menu.</p>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {MODELES.map((m) => {
            const actif = modele === m.id;
            return (
              <button
                key={m.id}
                onClick={() => { setModele(m.id); setErreur(null); }}
                aria-pressed={actif}
                className="font-body"
                style={{ display: "block", width: "100%", textAlign: "left", cursor: "pointer", background: actif ? "rgba(178,34,34,0.12)" : ttlColors.card, border: `1.5px solid ${actif ? ttlColors.red : ttlColors.cardBorder}`, borderRadius: 14, padding: "11px 12px" }}
              >
                <span style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <span style={{ color: ttlColors.text, fontSize: 18, fontWeight: 800, whiteSpace: "nowrap" }}>{m.id}</span>
                  <span style={{ color: ttlColors.muted, fontSize: 12.5 }}>{m.detail}</span>
                </span>
                <span style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4, marginTop: 8 }}>
                  {JOURS_COURTS.map((l, j) => {
                    const g = m.groupes.findIndex((gr) => (gr as readonly number[]).includes(j));
                    return (
                      <span key={j} style={{ height: 26, borderRadius: 7, background: TEINTES[g], border: g === 2 ? `1px solid ${ttlColors.red}` : "none", color: g === 0 ? "#fff" : ttlColors.text, fontSize: 11.5, fontWeight: 800, display: "flex", alignItems: "center", justifyContent: "center" }}>
                        {l}
                      </span>
                    );
                  })}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div style={{ background: ttlColors.surface, border: `1px solid ${ttlColors.surfaceBorder}`, borderRadius: 16, padding: "14px 14px 16px" }}>
        <p className="font-body" style={{ color: ttlColors.text, fontSize: 14.5, fontWeight: 800, margin: "0 0 4px" }}>2. Les repas que tu manges</p>
        <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12.5, margin: "0 0 10px", lineHeight: 1.4 }}>
          {max} repas au maximum{plan != null && plan <= 1400 ? ` avec ton plan à ${kcal(plan)}` : ""} : c&apos;est plus simple à tenir.
        </p>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {CRENEAUX.map((c) => {
            const actif = creneaux.includes(c.id);
            const plein = !actif && creneaux.length >= max;
            return (
              <button
                key={c.id}
                onClick={() => basculer(c.id)}
                disabled={plein}
                aria-pressed={actif}
                className="font-body"
                style={{ display: "flex", alignItems: "center", gap: 8, textAlign: "left", cursor: plein ? "not-allowed" : "pointer", opacity: plein ? 0.4 : 1, background: actif ? "rgba(178,34,34,0.12)" : ttlColors.card, border: `1.5px solid ${actif ? ttlColors.red : ttlColors.cardBorder}`, borderRadius: 12, padding: "11px 10px" }}
              >
                <span style={{ width: 20, height: 20, borderRadius: 6, flexShrink: 0, border: `2px solid ${actif ? ttlColors.red : ttlColors.muted}`, background: actif ? ttlColors.red : "transparent", color: "#fff", fontSize: 13, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center" }}>
                  {actif ? "✓" : ""}
                </span>
                <span style={{ color: ttlColors.text, fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>{c.emoji} {c.label}</span>
              </button>
            );
          })}
        </div>
        <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 12, margin: "10px 0 0" }}>{creneaux.length} / {max} repas choisis</p>
      </div>

      {erreur && <p className="font-body" role="alert" style={{ color: ttlColors.error, fontSize: 13.5, fontWeight: 600, margin: 0 }}>{erreur}</p>}

      <button
        onClick={valider}
        disabled={envoi}
        className="font-body"
        style={{ width: "100%", background: envoi ? ttlColors.muted : ttlColors.red, color: "#fff", border: "none", borderRadius: 14, padding: "16px 0", fontSize: 16, fontWeight: 800, cursor: envoi ? "wait" : "pointer" }}
      >
        {envoi ? "Enregistrement…" : batch ? "Enregistrer" : "Créer ma semaine"}
      </button>
    </div>
  );
}

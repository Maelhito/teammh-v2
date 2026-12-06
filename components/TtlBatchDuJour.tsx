"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ttlColors } from "@/lib/ttl-theme";
import type { TtlRecette } from "@/lib/ttl";
import { JOURS, bilanJour, creneauDe, groupeDuJour, type BatchCooking } from "@/lib/batch-cooking";
import PhotoPlat from "@/app/ttl/alimentation/PhotoPlat";
import LecteurPages from "@/app/ttl/alimentation/LecteurPages";

/**
 * Accueil TTL : le jour de batch cooking d'aujourd'hui. Toucher un repas ouvre
 * l'image de sa recette, seule (pas de défilement vers d'autres recettes) ; le
 * bas de la carte ouvre la journée dans « Ma semaine ».
 * `jour` : 0 = lundi, dans le fuseau de la cliente.
 */
export default function TtlBatchDuJour({ batch, recettes, jour, plan }: { batch: BatchCooking; recettes: TtlRecette[]; jour: number; plan: number | null }) {
  const parId = new Map(recettes.map((r) => [r.id, r]));
  const groupe = groupeDuJour(batch.modele, jour);
  const menu = batch.semaine[String(groupe)] ?? {};
  const bilan = bilanJour(batch, groupe, parId, plan);
  const vide = bilan.manquants === batch.creneaux.length;
  const [ouverte, setOuverte] = useState<TtlRecette | null>(null);
  const recettesDuJour = batch.creneaux.map((c) => (menu[c] ? parId.get(menu[c]!) : undefined)).filter((r): r is TtlRecette => !!r);

  // Pour que la recette s'ouvre tout de suite : ses images sont chargées en avance.
  const cleImages = recettesDuJour.map((r) => r.photo_url).join("|");
  useEffect(() => {
    if (!cleImages) return;
    const t = setTimeout(() => { for (const url of cleImages.split("|")) { const im = new Image(); im.src = url; } }, 800);
    return () => clearTimeout(t);
  }, [cleImages]);

  return (
    <div style={{ marginBottom: 22 }}>
      <div className="font-body" style={{ color: ttlColors.offWhite, fontSize: 15, letterSpacing: "1.5px", margin: "0 0 12px", paddingLeft: 10, borderLeft: `3px solid ${ttlColors.redBright}`, display: "flex", justifyContent: "space-between", alignItems: "center", fontWeight: 700 }}>
        <span>🍱 Mon batch cooking du jour</span>
        <span style={{ color: ttlColors.muted, fontSize: 11, letterSpacing: 0, fontWeight: 400 }}>{JOURS[jour]} · menu {groupe + 1}</span>
      </div>

      <div style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 20, overflow: "hidden" }}>
        {vide ? (
          <Link href={`/ttl/alimentation?jour=${jour}`} style={{ display: "block", textDecoration: "none", padding: "16px 18px" }}>
            <p className="font-body" style={{ color: ttlColors.text, fontSize: 14.5, fontWeight: 700, margin: 0 }}>Choisis tes recettes du jour</p>
            <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12.5, margin: "3px 0 0" }}>Ta semaine de batch cooking est vide pour {JOURS[jour].toLowerCase()} ›</p>
          </Link>
        ) : (
          <>
            {batch.creneaux.map((c, i) => {
              const k = creneauDe(c);
              const r = menu[c] ? parId.get(menu[c]!) : undefined;
              const ligne: React.CSSProperties = { display: "flex", alignItems: "center", gap: 12, padding: "10px 14px", textDecoration: "none", borderTop: i ? `1px solid ${ttlColors.cardBorder}` : "none" };
              return r ? (
                <button key={c} onClick={() => setOuverte(r)} aria-label={`Ouvrir la recette ${r.titre}`} style={{ ...ligne, width: "100%", textAlign: "left", background: "none", border: "none", borderTop: ligne.borderTop, cursor: "zoom-in" }}>
                  <PhotoPlat recette={r} style={{ width: 46, height: 46, borderRadius: "50%" }} />
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span className="font-body" style={{ display: "block", color: ttlColors.redBright, fontSize: 10.5, fontWeight: 700, letterSpacing: "0.03em" }}>{k.label.toUpperCase()}</span>
                    <span className="font-body" style={{ display: "block", color: ttlColors.text, fontSize: 13.5, fontWeight: 700, lineHeight: 1.25, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.titre}</span>
                  </span>
                  <span className="font-body" style={{ color: ttlColors.muted, fontSize: 18 }}>›</span>
                </button>
              ) : (
                <Link key={c} href={`/ttl/alimentation?jour=${jour}`} style={ligne}>
                  <span style={{ width: 46, height: 46, borderRadius: "50%", border: `1.5px dashed ${ttlColors.muted}`, display: "flex", alignItems: "center", justifyContent: "center", fontSize: 19, flexShrink: 0 }}>{k.emoji}</span>
                  <span className="font-body" style={{ flex: 1, color: ttlColors.muted, fontSize: 13 }}>{k.label} : à choisir</span>
                  <span className="font-body" style={{ color: ttlColors.muted, fontSize: 18 }}>›</span>
                </Link>
              );
            })}
            <Link href={`/ttl/alimentation?jour=${jour}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", textDecoration: "none", padding: "11px 14px", background: "rgba(178,34,34,0.08)", borderTop: `1px solid ${ttlColors.cardBorder}` }}>
              <span className="font-body" style={{ color: ttlColors.text, fontSize: 12.5, fontWeight: 700 }}>
                {bilan.total.toLocaleString("fr-FR")} kcal{plan != null ? ` / ${plan.toLocaleString("fr-FR")}` : ""}
                {bilan.verdict === "trop" || bilan.verdict === "pas_assez" ? " ⚠️" : bilan.verdict === "ok" ? " ✓" : ""}
              </span>
              <span className="font-body" style={{ color: ttlColors.redBright, fontSize: 12.5, fontWeight: 800 }}>Voir ma semaine ›</span>
            </Link>
          </>
        )}
      </div>

      {ouverte && (
        <LecteurPages titre={ouverte.titre} libelle="Recette" pages={[ouverte.photo_url]} depart={0} onClose={() => setOuverte(null)} />
      )}
    </div>
  );
}

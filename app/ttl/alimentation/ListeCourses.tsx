"use client";

import { useEffect, useRef, useState } from "react";
import { ttlColors } from "@/lib/ttl-theme";
import { PERSONNES_MAX, RAYONS, listeEnTexte, texteQuantites, type Article } from "@/lib/liste-courses";
import PleinEcran from "./PleinEcran";

/**
 * Liste de courses de la semaine de batch cooking, à cocher au magasin.
 * Calculée par le serveur depuis la semaine enregistrée ; les cases cochées
 * sont gardées (même liste sur tous ses appareils) jusqu'à la nouvelle semaine.
 */
export default function ListeCourses({ onClose }: { onClose: () => void }) {
  const [articles, setArticles] = useState<Article[] | null>(null);
  const [cochees, setCochees] = useState<string[]>([]);
  const [nbRecettes, setNbRecettes] = useState(0);
  const [personnes, setPersonnes] = useState(1);
  const [sansIngredients, setSansIngredients] = useState<string[]>([]);
  const [erreur, setErreur] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const envoi = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    fetch("/api/ttl/liste-courses", { cache: "no-store" })
      .then(async (r) => {
        const d = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(d.error ?? "Ta liste de courses n'a pas pu être chargée, réessaie.");
        setArticles(d.articles ?? []);
        setCochees(d.cochees ?? []);
        setNbRecettes(d.nbRecettes ?? 0);
        setPersonnes(d.personnes ?? 1);
        setSansIngredients(d.sansIngredients ?? []);
      })
      .catch((e) => setErreur(e instanceof Error ? e.message : "Ta liste de courses n'a pas pu être chargée, réessaie."));
  }, []);

  /** Coche tout de suite à l'écran ; l'enregistrement part peu après (plusieurs cases d'un coup). */
  function enregistrer(nouvelles: string[]) {
    setCochees(nouvelles);
    if (envoi.current) clearTimeout(envoi.current);
    envoi.current = setTimeout(() => {
      fetch("/api/ttl/liste-courses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cochees: nouvelles }) })
        .then((r) => { if (!r.ok) throw new Error(); setErreur(null); })
        .catch(() => setErreur("Tes cases cochées n'ont pas été enregistrées. Vérifie ta connexion."));
    }, 400);
  }

  function changerPersonnes(n: number) {
    const v = Math.min(PERSONNES_MAX, Math.max(1, n));
    setPersonnes(v);
    fetch("/api/ttl/liste-courses", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ personnes: v }) })
      .then((r) => { if (!r.ok) throw new Error(); })
      .catch(() => setErreur("Le nombre de personnes n'a pas été enregistré. Vérifie ta connexion."));
  }

  function basculer(cle: string) {
    enregistrer(cochees.includes(cle) ? cochees.filter((c) => c !== cle) : [...cochees, cle]);
  }

  async function partager() {
    if (!articles) return;
    const texte = listeEnTexte(articles, cochees, personnes);
    try {
      if (navigator.share) await navigator.share({ text: texte });
      else {
        await navigator.clipboard.writeText(texte);
        setMessage("Liste copiée : colle-la dans un message.");
      }
    } catch { /* partage annulé */ }
  }

  const total = articles?.length ?? 0;
  const faits = articles ? articles.filter((a) => cochees.includes(a.cle)).length : 0;

  return (
    <PleinEcran titre="🛒 Ma liste de courses" onClose={onClose}>
      {erreur && <p className="font-body" role="alert" style={{ color: ttlColors.error, fontSize: 13, fontWeight: 600, margin: "0 0 10px" }}>{erreur}</p>}

      {!articles && !erreur && <p className="font-body" style={{ color: ttlColors.muted, fontSize: 13.5 }}>Préparation de ta liste…</p>}

      {articles && total === 0 && (
        <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 14, lineHeight: 1.5 }}>
          Ta liste est vide : ajoute des recettes à ta semaine de batch cooking, elle se remplit toute seule.
        </p>
      )}

      {articles && total > 0 && (
        <>
          {/* Pour toute la famille : les quantités sont multipliées par le nombre de personnes. */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, background: ttlColors.surface, border: `1px solid ${ttlColors.surfaceBorder}`, borderRadius: 16, padding: "12px 14px", marginBottom: 10 }}>
            <span style={{ fontSize: 24 }}>👥</span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="font-body" style={{ display: "block", color: ttlColors.text, fontSize: 14, fontWeight: 800 }}>Personnes qui mangent</span>
              <span className="font-body" style={{ display: "block", color: ttlColors.muted, fontSize: 12, marginTop: 1 }}>Les quantités s&apos;adaptent toutes seules</span>
            </span>
            <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <button onClick={() => changerPersonnes(personnes - 1)} disabled={personnes <= 1} aria-label="Une personne de moins" style={{ ...stepper, opacity: personnes <= 1 ? 0.35 : 1 }}>−</button>
              <span className="font-body" aria-live="polite" style={{ color: ttlColors.text, fontSize: 20, fontWeight: 800, minWidth: 22, textAlign: "center" }}>{personnes}</span>
              <button onClick={() => changerPersonnes(personnes + 1)} disabled={personnes >= PERSONNES_MAX} aria-label="Une personne de plus" style={{ ...stepper, opacity: personnes >= PERSONNES_MAX ? 0.35 : 1 }}>+</button>
            </span>
          </div>

          <div style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, padding: "12px 14px", marginBottom: 12 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
              <p className="font-body" style={{ color: ttlColors.text, fontSize: 14, fontWeight: 700, margin: 0 }}>
                Pour ta semaine · {nbRecettes} recette{nbRecettes > 1 ? "s" : ""}{personnes > 1 ? ` · ${personnes} pers.` : ""}
              </p>
              <p className="font-body" style={{ color: ttlColors.text, fontSize: 14, fontWeight: 800, margin: 0 }}>{faits} / {total}</p>
            </div>
            <div style={{ height: 8, borderRadius: 8, background: ttlColors.veil, marginTop: 8, overflow: "hidden" }}>
              <div style={{ width: `${total ? (faits / total) * 100 : 0}%`, height: "100%", background: ttlColors.red, borderRadius: 8, transition: "width 0.2s" }} />
            </div>
            <p className="font-body" style={{ color: ttlColors.muted, fontSize: 12, margin: "8px 0 0", lineHeight: 1.4 }}>
              Quantités pour tous les jours de ta semaine. Touche un article quand il est dans ton panier.
            </p>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: faits ? "1fr auto" : "1fr", gap: 8, marginBottom: 6 }}>
            <button onClick={partager} className="font-body" style={{ background: ttlColors.red, color: "#fff", border: "none", borderRadius: 12, padding: "12px 0", fontSize: 14, fontWeight: 800, cursor: "pointer" }}>
              📤 Envoyer ma liste
            </button>
            {faits > 0 && (
              <button onClick={() => enregistrer([])} className="font-body" style={{ background: "transparent", color: ttlColors.text, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 12, padding: "12px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>
                Tout décocher
              </button>
            )}
          </div>
          {message && <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 12.5, margin: "4px 0 0" }}>{message}</p>}
          {sansIngredients.length > 0 && (
            <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 12.5, margin: "10px 0 0", lineHeight: 1.45 }}>
              ⚠️ Pas encore d&apos;ingrédients pour : {sansIngredients.join(", ")}. Regarde la recette pour les ajouter à ta liste.
            </p>
          )}

          {RAYONS.map((rayon) => {
            const duRayon = articles.filter((a) => a.rayon === rayon.id);
            if (!duRayon.length) return null;
            // Ce qui est déjà dans le panier descend en bas du rayon.
            const tries = [...duRayon].sort((a, b) => Number(cochees.includes(a.cle)) - Number(cochees.includes(b.cle)));
            return (
              <div key={rayon.id} style={{ marginTop: 18 }}>
                <p className="font-body" style={{ color: ttlColors.text, fontSize: 14.5, fontWeight: 800, margin: "0 0 8px" }}>
                  {rayon.emoji} {rayon.label} <span style={{ color: ttlColors.muted, fontSize: 12, fontWeight: 500 }}>· {duRayon.filter((a) => !cochees.includes(a.cle)).length}</span>
                </p>
                <div style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, overflow: "hidden" }}>
                  {tries.map((a, i) => {
                    const fait = cochees.includes(a.cle);
                    return (
                      <button
                        key={a.cle}
                        onClick={() => basculer(a.cle)}
                        aria-pressed={fait}
                        className="font-body"
                        style={{ display: "flex", alignItems: "center", gap: 12, width: "100%", textAlign: "left", cursor: "pointer", background: "none", border: "none", borderTop: i ? `1px solid ${ttlColors.cardBorder}` : "none", padding: "11px 14px", opacity: fait ? 0.5 : 1 }}
                      >
                        <span style={{ width: 22, height: 22, borderRadius: "50%", flexShrink: 0, border: `2px solid ${fait ? ttlColors.red : ttlColors.muted}`, background: fait ? ttlColors.red : "transparent", color: "#fff", fontSize: 13, fontWeight: 900, display: "flex", alignItems: "center", justifyContent: "center" }}>
                          {fait ? "✓" : ""}
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>
                          <span style={{ display: "block", color: ttlColors.text, fontSize: 14, fontWeight: 700, textDecoration: fait ? "line-through" : "none" }}>{a.nom}</span>
                          <span style={{ display: "block", color: ttlColors.muted, fontSize: 11.5, marginTop: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {a.recettes.join(" · ")}
                          </span>
                        </span>
                        <span style={{ flexShrink: 0, color: ttlColors.text, fontSize: 13.5, fontWeight: 800, textAlign: "right", maxWidth: 110 }}>{texteQuantites(a, personnes)}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
      )}
    </PleinEcran>
  );
}

const stepper: React.CSSProperties = {
  width: 36, height: 36, borderRadius: "50%", border: `1px solid ${ttlColors.cardBorder}`, background: ttlColors.card, color: ttlColors.text, fontSize: 20, fontWeight: 700, cursor: "pointer", lineHeight: 1,
};

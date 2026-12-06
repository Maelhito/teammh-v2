"use client";

/**
 * 🎄 Bingo de décembre — la grille de la cliente (éphémère, voir lib/bingo-decembre.ts).
 * Rendue sur l'accueil entre « Cette semaine » et « Tâches », seulement en décembre.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { DEFIS, NB_CASES, RECOMPENSE, TAILLE, calculerBingo, type EtatBingo } from "@/lib/bingo-decembre";
import { ttlColors } from "@/lib/ttl-theme";
import TtlEnTeteRepliable from "@/components/TtlEnTeteRepliable";

const ROUGE = "#B22222";
const VERT = "#4ADE80";
const CLE_MASQUE = "bingo-decembre-masque";
export const EVENEMENT_OUVRIR = "bingo-decembre:ouvrir";

/**
 * Couleurs selon l'app : TTM garde ses couleurs sombres d'origine ; TTL suit le
 * mode nuit / jour choisi par la cliente (variables CSS de lib/ttl-theme).
 */
const THEMES = {
  ttm: {
    marque: "TIME TO MOVE", marge: 16,
    titre: "#F5F5F0", texte: "#F5F5F0", bord: "#2a2a2a", discret: "#888",
    caseFond: "#151515", caseBord: "#262626", caseTexte: "#C9C9C4", caseTexteCochee: "#E8FBEF",
    erreur: "#F87171", carte: "#111", carteBord: "#1a1a1a", libelle: "#666", attenue: "#777",
    pastilleFond: "#1d1d1d", pastilleTexte: "#999", note: "#555", regles: "#9A9A95",
    feuille: "#141414", bouton: "#222", boutonTexte: "#AAA", boutonBord: "#333", vertTexte: VERT,
  },
  ttl: {
    marque: "TIME TO LIVE", marge: 0,
    titre: ttlColors.text, texte: ttlColors.text, bord: ttlColors.cardBorder, discret: ttlColors.muted,
    caseFond: ttlColors.card, caseBord: ttlColors.cardBorder, caseTexte: ttlColors.textSoft, caseTexteCochee: ttlColors.text,
    erreur: ttlColors.error, carte: ttlColors.card, carteBord: ttlColors.cardBorder, libelle: ttlColors.muted, attenue: ttlColors.muted,
    pastilleFond: ttlColors.veil, pastilleTexte: ttlColors.muted, note: ttlColors.muted, regles: ttlColors.textSoft,
    feuille: ttlColors.card, bouton: ttlColors.veil, boutonTexte: ttlColors.textSoft, boutonBord: ttlColors.cardBorder, vertTexte: ttlColors.green,
  },
};

/** Une nouvelle ligne complète (son numéro : 1 = la première…) ou la grille entière. */
type Fete = { ligne: number } | "grilleComplete";

function ordinal(n: number): string {
  return ["PREMIÈRE", "DEUXIÈME", "TROISIÈME", "QUATRIÈME", "CINQUIÈME"][n - 1] ?? `${n}ᵉ`;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
}

function messageProgression(n: number): string {
  if (n === 0) return "25 défis t'attendent ce mois-ci. Commence par celui que tu veux !";
  if (n === NB_CASES) return "Tu as validé 25/25 défis ! Grille complète 🏆";
  if (n >= 20) return `Tu as validé ${n}/25 défis ! Plus que ${NB_CASES - n}, tu y es presque !`;
  return `Tu as validé ${n}/25 défis ! Continue comme ça !`;
}

interface Props {
  etatInitial: EtatBingo;
  prenom: string;
  /** Aperçu coach : on montre la grille de la cliente, sans pouvoir cocher. */
  lectureSeule?: boolean;
  /** L'app où la grille est affichée (couleurs et marges). TTM par défaut. */
  app?: "ttm" | "ttl";
}

export default function BingoDecembre({ etatInitial, prenom, lectureSeule = false, app = "ttm" }: Props) {
  const T = THEMES[app];
  const [etat, setEtat] = useState<EtatBingo>(etatInitial);
  const [ouvert, setOuvert] = useState(true);
  const [selection, setSelection] = useState<number | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fete, setFete] = useState<Fete | null>(null);
  const [derniereCochee, setDerniereCochee] = useState<number | null>(null);
  const [reglesOuvertes, setReglesOuvertes] = useState(false);
  const racine = useRef<HTMLElement>(null);

  // Préférence « masqué » — propre à l'appareil, n'affecte que l'affichage.
  useEffect(() => {
    try {
      if (localStorage.getItem(CLE_MASQUE) === "1") setOuvert(false);
    } catch { /* navigation privée */ }
  }, []);

  function basculerAffichage(valeur: boolean) {
    setOuvert(valeur);
    try { localStorage.setItem(CLE_MASQUE, valeur ? "0" : "1"); } catch { /* navigation privée */ }
  }

  // La cloche demande d'ouvrir le bingo.
  useEffect(() => {
    function ouvrir() {
      basculerAffichage(true);
      requestAnimationFrame(() => racine.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
    window.addEventListener(EVENEMENT_OUVRIR, ouvrir);
    return () => window.removeEventListener(EVENEMENT_OUVRIR, ouvrir);
  }, []);

  // Synchronisation entre appareils : on relit la grille quand l'app revient au premier plan.
  const recharger = useCallback(async () => {
    if (lectureSeule) return;
    try {
      const r = await fetch("/api/bingo-decembre", { cache: "no-store" });
      if (!r.ok) return;
      const d = await r.json();
      if (d?.etat) setEtat(d.etat);
    } catch { /* hors ligne : on garde l'affichage */ }
  }, [lectureSeule]);

  useEffect(() => {
    function auRetour() {
      if (document.visibilityState === "visible") recharger();
    }
    document.addEventListener("visibilitychange", auRetour);
    return () => document.removeEventListener("visibilitychange", auRetour);
  }, [recharger]);

  async function valider(index: number, cochee: boolean) {
    if (lectureSeule || enCours) return;
    const avant = etat;
    setErreur(null);
    setEnCours(true);

    // Affichage immédiat, puis l'état du serveur fait foi.
    const provisoire = { ...avant.cochees };
    if (cochee) provisoire[index] = new Date().toISOString();
    else delete provisoire[index];
    setEtat(calculerBingo(provisoire));
    setSelection(null);
    if (cochee) setDerniereCochee(index);

    try {
      const r = await fetch("/api/bingo-decembre", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ case: index, cochee }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok || !d?.etat) throw new Error(d?.error ?? "Erreur");
      const apres: EtatBingo = d.etat;
      setEtat(apres);

      // Grille complète ou nouvelle ligne ? On fête.
      if (cochee) {
        if (!avant.grilleCompleteLe && apres.grilleCompleteLe) setFete("grilleComplete");
        else if (apres.lignesCompletes.length > avant.lignesCompletes.length) setFete({ ligne: apres.lignesCompletes.length });
      }
    } catch (e) {
      setEtat(avant);
      setErreur(e instanceof Error && e.message !== "Erreur" ? e.message : "La case n'a pas pu être enregistrée. Vérifie ta connexion et réessaie.");
    } finally {
      setEnCours(false);
    }
  }

  // Cases des lignes complètes, pour la mise en valeur.
  const casesEnLigne = new Set(etat.lignesCompletes.flatMap((l) => l.cases));

  const defi = selection !== null ? DEFIS[selection] : null;
  const cocheeLe = selection !== null ? etat.cochees[selection] : undefined;

  return (
    <section ref={racine} id="bingo-decembre" style={{ scrollMarginTop: 70 }}>
      <style>{CSS}</style>

      {/* ── En-tête de section : sur TTL, le même que « Mon parcours » (bouton tout à droite) ── */}
      {app === "ttl" ? (
        <TtlEnTeteRepliable titre="Bingo de décembre 🎄" compteur={`${etat.nbCochees}/25`} ouvert={ouvert} onBasculer={() => basculerAffichage(!ouvert)} style={{ margin: "0 0 12px" }} />
      ) : (
      /* ── TTM : en-tête de section, comme « Cette semaine » et « Tâches » ── */
      <div style={{ display: "flex", alignItems: "center", gap: 8, padding: `24px ${T.marge}px 10px` }}>
        <span style={{ display: "inline-block", width: 3, height: 18, backgroundColor: ROUGE, borderRadius: 2, flexShrink: 0 }} />
        <h2 className="font-title" style={{ fontSize: "1.1rem", color: T.titre, lineHeight: 1, letterSpacing: "0.06em", margin: 0 }}>
          BINGO DE DÉCEMBRE 🎄
        </h2>
        <button
          onClick={() => basculerAffichage(!ouvert)}
          className="font-body"
          aria-expanded={ouvert}
          style={{ marginLeft: "auto", background: "none", border: `1px solid ${T.bord}`, borderRadius: 8, padding: "4px 10px", color: T.discret, fontSize: "0.7rem", fontWeight: 700, cursor: "pointer", display: "flex", alignItems: "center", gap: 5 }}
        >
          {ouvert ? "Masquer" : `Afficher · ${etat.nbCochees}/25`}
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ transform: ouvert ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </button>
      </div>
      )}

      {ouvert && (
        <div style={{ padding: `0 ${T.marge}px 4px` }} className="bgd-apparition">
          {/* ── Carte de progression ── */}
          <div style={{ position: "relative", overflow: "hidden", borderRadius: 16, padding: "18px 18px 16px", background: "linear-gradient(140deg, #3d0909 0%, #8B0000 55%, #B22222 100%)", border: "1px solid rgba(255,255,255,0.08)" }}>
            <Flocons />
            <div style={{ position: "relative" }}>
              <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "rgba(255,255,255,0.6)", letterSpacing: "0.1em", margin: 0 }}>
                {T.marque} · DÉCEMBRE
              </p>
              <p className="font-title" style={{ fontSize: "1.45rem", color: "#FFF", letterSpacing: "0.03em", margin: "4px 0 2px", lineHeight: 1.05 }}>
                25 défis pour finir l&apos;année en beauté
              </p>
              <p className="font-body" style={{ fontSize: "0.8rem", color: "rgba(255,255,255,0.85)", margin: "6px 0 12px", fontWeight: 600 }}>
                {messageProgression(etat.nbCochees)}
              </p>

              {/* Barre de progression */}
              <div style={{ height: 8, backgroundColor: "rgba(0,0,0,0.3)", borderRadius: 6, overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${(etat.nbCochees / NB_CASES) * 100}%`, background: `linear-gradient(90deg, #22C55E, ${VERT})`, borderRadius: 6, transition: "width 0.5s cubic-bezier(.2,.8,.2,1)" }} />
              </div>

              <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
                <Pastille titre="Défis" valeur={`${etat.nbCochees}/25`} />
                <Pastille titre="Lignes complètes" valeur={`${etat.lignesCompletes.length}`} />
              </div>
            </div>
          </div>

          {/* ── La grille ── */}
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${TAILLE}, 1fr)`, gap: 5, marginTop: 12 }}>
            {DEFIS.map((d) => {
              const coche = Boolean(etat.cochees[d.index]);
              const dansSens = casesEnLigne.has(d.index);
              return (
                <button
                  key={d.index}
                  onClick={() => { setErreur(null); setSelection(d.index); }}
                  aria-label={`${d.texte}${coche ? " — validé" : ""}`}
                  aria-pressed={coche}
                  className={`bgd-case${coche && derniereCochee === d.index ? " bgd-pop" : ""}${dansSens ? " bgd-ligne" : ""}`}
                  style={{
                    position: "relative",
                    aspectRatio: "1 / 1.15",
                    minWidth: 0,
                    padding: "6px 3px 5px",
                    borderRadius: 11,
                    cursor: "pointer",
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 3,
                    textAlign: "center",
                    backgroundColor: dansSens ? "rgba(74,222,128,0.22)" : coche ? "rgba(74,222,128,0.12)" : T.caseFond,
                    border: `1.5px solid ${dansSens ? VERT : coche ? "rgba(74,222,128,0.55)" : T.caseBord}`,
                    transition: "background-color 0.2s, border-color 0.2s",
                  }}
                >
                  <span style={{ fontSize: "1.25rem", lineHeight: 1, filter: coche ? "none" : "saturate(0.9)" }}>{d.emoji}</span>
                  <span className="font-body" style={{ fontSize: "0.6rem", lineHeight: 1.15, fontWeight: 700, color: coche ? T.caseTexteCochee : T.caseTexte, overflowWrap: "break-word", hyphens: "manual" }}>
                    {d.court}
                  </span>
                  {coche && (
                    <span style={{ position: "absolute", top: 3, right: 3, width: 16, height: 16, borderRadius: "50%", backgroundColor: VERT, display: "flex", alignItems: "center", justifyContent: "center" }}>
                      <svg width="9" height="9" viewBox="0 0 12 12" fill="none" stroke="#0D0D0D" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round"><polyline points="2 6 5 9 10 3" /></svg>
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {erreur && (
            <p className="font-body" style={{ fontSize: "0.75rem", color: T.erreur, margin: "10px 2px 0" }}>{erreur}</p>
          )}

          {/* ── La récompense (une seule : la grille complète) ── */}
          <div style={{ backgroundColor: T.carte, border: `1px solid ${etat.grilleCompleteLe ? "rgba(74,222,128,0.35)" : T.carteBord}`, borderRadius: 14, padding: "12px 14px", marginTop: 12 }}>
            <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: T.libelle, letterSpacing: "0.08em", margin: "0 0 8px" }}>
              LA RÉCOMPENSE
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span style={{ fontSize: "1.6rem", filter: etat.grilleCompleteLe ? "none" : "grayscale(0.4)" }}>🏆</span>
              <div style={{ flex: 1, minWidth: 0 }}>
                <p className="font-body" style={{ fontSize: "0.86rem", fontWeight: 800, color: T.texte, margin: 0 }}>
                  {RECOMPENSE.charAt(0).toUpperCase() + RECOMPENSE.slice(1)}
                </p>
                <p className="font-body" style={{ fontSize: "0.68rem", color: T.attenue, margin: "2px 0 0", lineHeight: 1.4 }}>
                  {etat.grilleCompleteLe
                    ? `Grille complétée le ${formatDate(etat.grilleCompleteLe)}`
                    : "Pour la première guerrière qui complète toute la grille"}
                </p>
              </div>
              <span
                className="font-body"
                style={{ flexShrink: 0, fontSize: "0.66rem", fontWeight: 800, padding: "3px 9px", borderRadius: 20, color: etat.grilleCompleteLe ? "#0D0D0D" : T.pastilleTexte, backgroundColor: etat.grilleCompleteLe ? VERT : T.pastilleFond, border: etat.grilleCompleteLe ? "none" : `1px solid ${T.bord}` }}
              >
                {etat.grilleCompleteLe ? "Complétée ✓" : `${etat.nbCochees}/25`}
              </span>
            </div>
            <p className="font-body" style={{ fontSize: "0.66rem", color: T.note, margin: "10px 0 0", lineHeight: 1.4 }}>
              Seule la première à valider les 25 défis la remporte : l&apos;heure de ta validation est enregistrée et la team annonce la gagnante. Les lignes ne donnent pas de récompense, mais elles se fêtent ! 🎉
            </p>
          </div>

          {/* ── Les règles ── */}
          <button
            onClick={() => setReglesOuvertes(!reglesOuvertes)}
            className="font-body"
            style={{ width: "100%", marginTop: 8, background: "none", border: "none", color: T.attenue, fontSize: "0.72rem", fontWeight: 700, cursor: "pointer", padding: "6px 0", textAlign: "left" }}
          >
            {reglesOuvertes ? "▾" : "▸"} Comment ça marche ?
          </button>
          {reglesOuvertes && (
            <ul className="font-body" style={{ margin: "0 0 4px", padding: "0 0 0 18px", color: T.regles, fontSize: "0.74rem", lineHeight: 1.55 }}>
              <li>Fais les défis dans l&apos;ordre que tu veux, pendant tout le mois de décembre.</li>
              <li>Touche une case pour lire le défi, puis valide-le quand tu l&apos;as réalisé.</li>
              <li>Une ligne = 5 cases alignées, à l&apos;horizontale ou à la verticale (les diagonales ne comptent pas). Chaque ligne complète se fête : partage-la dans le groupe !</li>
              <li>La première guerrière qui valide les 25 défis remporte {RECOMPENSE.replace("ton", "son")}.</li>
              <li>Une erreur ? Touche la case et décoche-la : tes autres cases restent validées.</li>
            </ul>
          )}
        </div>
      )}

      {/* ── Fiche du défi ── */}
      {defi && (
        <div className="bgd-fond" onClick={() => setSelection(null)} style={{ position: "fixed", inset: 0, zIndex: 80, backgroundColor: "rgba(0,0,0,0.65)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
          <div
            className="bgd-feuille"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            style={{ width: "100%", maxWidth: 480, backgroundColor: T.feuille, borderTop: `3px solid ${cocheeLe ? VERT : ROUGE}`, borderRadius: "22px 22px 0 0", padding: "22px 20px calc(22px + env(safe-area-inset-bottom))" }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span style={{ fontSize: "2.2rem", lineHeight: 1 }}>{defi.emoji}</span>
              <div style={{ flex: 1 }}>
                <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: T.libelle, letterSpacing: "0.08em", margin: 0 }}>
                  DÉFI {defi.index + 1}/25 · LIGNE {Math.floor(defi.index / TAILLE) + 1} · CASE {(defi.index % TAILLE) + 1}
                </p>
                <p className="font-title" style={{ fontSize: "1.25rem", color: T.texte, margin: "2px 0 0", letterSpacing: "0.03em" }}>{defi.court}</p>
              </div>
              <button onClick={() => setSelection(null)} aria-label="Fermer" style={{ background: T.bouton, border: "none", width: 32, height: 32, borderRadius: "50%", color: T.boutonTexte, fontSize: "1rem", cursor: "pointer", flexShrink: 0 }}>✕</button>
            </div>

            <p className="font-body" style={{ fontSize: "1rem", color: T.texte, lineHeight: 1.5, margin: "16px 0 18px", fontWeight: 500 }}>
              {defi.texte}
            </p>

            {cocheeLe && (
              <p className="font-body" style={{ fontSize: "0.78rem", color: T.vertTexte, fontWeight: 700, margin: "0 0 12px" }}>
                ✓ Défi validé le {formatDate(cocheeLe)}
              </p>
            )}

            {lectureSeule ? (
              <p className="font-body" style={{ fontSize: "0.75rem", color: T.attenue, margin: 0 }}>Mode aperçu : lecture seule.</p>
            ) : cocheeLe ? (
              <button
                onClick={() => valider(defi.index, false)}
                disabled={enCours}
                className="font-body"
                style={{ width: "100%", padding: "13px", borderRadius: 12, background: "none", border: `1px solid ${T.boutonBord}`, color: T.boutonTexte, fontSize: "0.85rem", fontWeight: 700, cursor: "pointer" }}
              >
                Décocher (je me suis trompée)
              </button>
            ) : (
              <button
                onClick={() => valider(defi.index, true)}
                disabled={enCours}
                className="font-body"
                style={{ width: "100%", padding: "15px", borderRadius: 12, backgroundColor: ROUGE, border: "none", color: "#FFF", fontSize: "0.95rem", fontWeight: 800, letterSpacing: "0.02em", cursor: "pointer", boxShadow: "0 6px 20px rgba(178,34,34,0.35)" }}
              >
                ✓ J&apos;ai réalisé ce défi
              </button>
            )}
          </div>
        </div>
      )}

      {/* ── Messages de félicitations ── */}
      {fete && <Felicitations fete={fete} prenom={prenom} onFermer={() => setFete(null)} />}
    </section>
  );
}

function Pastille({ titre, valeur, sousTitre }: { titre: string; valeur: string; sousTitre?: string }) {
  return (
    <div style={{ flex: 1, minWidth: 0, backgroundColor: "rgba(0,0,0,0.25)", borderRadius: 10, padding: "7px 8px" }}>
      <p className="font-body" style={{ fontSize: "0.56rem", fontWeight: 700, color: "rgba(255,255,255,0.55)", letterSpacing: "0.08em", margin: 0 }}>{titre.toUpperCase()}</p>
      <p className="font-body" style={{ fontSize: "0.82rem", fontWeight: 800, color: "#FFF", margin: "1px 0 0", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{valeur}</p>
      {sousTitre && <p className="font-body" style={{ fontSize: "0.55rem", color: "rgba(255,255,255,0.5)", margin: 0 }}>{sousTitre}</p>}
    </div>
  );
}

function Flocons() {
  const flocons = ["❄", "✦", "❄", "✧", "❄", "✦", "❄"];
  return (
    <div aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {flocons.map((f, i) => (
        <span
          key={i}
          className="bgd-flocon"
          style={{ left: `${8 + i * 13}%`, animationDelay: `${i * 1.3}s`, animationDuration: `${7 + (i % 3) * 2}s`, fontSize: `${0.55 + (i % 3) * 0.2}rem` }}
        >
          {f}
        </span>
      ))}
    </div>
  );
}

function Felicitations({ fete, prenom, onFermer }: { fete: Fete; prenom: string; onFermer: () => void }) {
  const contenu =
    fete === "grilleComplete"
      ? {
          icone: "🏆",
          titre: "GRILLE COMPLÈTE\u00a0!",
          texte: `Incroyable ${prenom} ! Tu as relevé les 25 défis de décembre.`,
          suite: `La première à compléter la grille remporte ${RECOMPENSE.replace("ton", "son")} : l'heure de ta validation est enregistrée et la team annonce la gagnante très vite. Partage ta victoire dans le groupe ! 🎄`,
        }
      : fete.ligne === 1
        ? {
            icone: "🎉",
            titre: "PREMIÈRE LIGNE\u00a0!",
            texte: `Bravo ${prenom} ! Ta première ligne est complète.`,
            suite: "Partage-le dans le groupe pour motiver les autres guerrières ! Prochain objectif : la grille complète.",
          }
        : {
            icone: "🔥",
            titre: `${ordinal(fete.ligne)} LIGNE\u00a0!`,
            texte: `Encore une ligne complète, ${prenom} ! Ça fait ${fete.ligne} lignes.`,
            suite: "Partage-le dans le groupe ! Continue jusqu'à la grille complète.",
          };

  const confettis = Array.from({ length: fete === "grilleComplete" ? 28 : 16 }, (_, i) => i);

  return (
    <div onClick={onFermer} className="bgd-fond" style={{ position: "fixed", inset: 0, zIndex: 90, backgroundColor: "rgba(0,0,0,0.75)", display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}>
      <div aria-hidden style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
        {confettis.map((i) => (
          <span key={i} className="bgd-confetti" style={{ left: `${(i * 37) % 100}%`, animationDelay: `${(i % 8) * 0.15}s`, fontSize: `${0.9 + (i % 4) * 0.25}rem` }}>
            {["🎄", "❄️", "✨", "⭐", "🎁"][i % 5]}
          </span>
        ))}
      </div>
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        className="bgd-victoire"
        style={{ position: "relative", width: "100%", maxWidth: 360, borderRadius: 22, padding: "28px 22px 22px", textAlign: "center", background: fete === "grilleComplete" ? "linear-gradient(160deg, #0f3d22 0%, #14532d 45%, #8B0000 100%)" : "linear-gradient(160deg, #3d0909 0%, #B22222 100%)", border: "1px solid rgba(255,255,255,0.15)", boxShadow: "0 20px 60px rgba(0,0,0,0.6)" }}
      >
        <div style={{ fontSize: fete === "grilleComplete" ? "3.6rem" : "3rem", lineHeight: 1 }}>{contenu.icone}</div>
        <p className="font-title" style={{ fontSize: "2rem", color: "#FFF", letterSpacing: "0.04em", margin: "10px 0 6px" }}>{contenu.titre}</p>
        <p className="font-body" style={{ fontSize: "0.92rem", color: "#FFF", lineHeight: 1.45, margin: 0, fontWeight: 600 }}>{contenu.texte}</p>
        <p className="font-body" style={{ fontSize: "0.8rem", color: "rgba(255,255,255,0.75)", lineHeight: 1.45, margin: "10px 0 18px" }}>{contenu.suite}</p>
        <button onClick={onFermer} className="font-body" style={{ width: "100%", padding: "13px", borderRadius: 12, backgroundColor: "#FFF", border: "none", color: "#8B0000", fontSize: "0.9rem", fontWeight: 800, cursor: "pointer" }}>
          Continuer
        </button>
      </div>
    </div>
  );
}

const CSS = `
.bgd-case { -webkit-tap-highlight-color: transparent; }
.bgd-case:active { transform: scale(0.95); }
.bgd-pop { animation: bgd-pop 0.45s cubic-bezier(.2,1.6,.4,1); }
@keyframes bgd-pop { 0% { transform: scale(0.85); } 60% { transform: scale(1.08); } 100% { transform: scale(1); } }
.bgd-ligne { box-shadow: 0 0 12px rgba(74,222,128,0.35); }
.bgd-apparition { animation: bgd-apparition 0.25s ease-out; }
@keyframes bgd-apparition { from { opacity: 0; transform: translateY(-4px); } to { opacity: 1; transform: none; } }
.bgd-fond { animation: bgd-fond 0.2s ease-out; }
@keyframes bgd-fond { from { opacity: 0; } to { opacity: 1; } }
.bgd-feuille { animation: bgd-feuille 0.28s cubic-bezier(.2,.9,.3,1); }
@keyframes bgd-feuille { from { transform: translateY(100%); } to { transform: none; } }
.bgd-victoire { animation: bgd-victoire 0.5s cubic-bezier(.2,1.4,.4,1); }
@keyframes bgd-victoire { from { transform: scale(0.7); opacity: 0; } to { transform: none; opacity: 1; } }
.bgd-flocon { position: absolute; top: -12px; color: rgba(255,255,255,0.35); animation-name: bgd-neige; animation-timing-function: linear; animation-iteration-count: infinite; }
@keyframes bgd-neige { from { transform: translateY(0) rotate(0deg); } to { transform: translateY(240px) rotate(180deg); } }
.bgd-confetti { position: absolute; top: -40px; animation: bgd-chute 2.6s ease-in forwards; }
@keyframes bgd-chute { from { transform: translateY(0) rotate(0deg); opacity: 1; } to { transform: translateY(110vh) rotate(320deg); opacity: 0.7; } }
@media (prefers-reduced-motion: reduce) {
  .bgd-pop, .bgd-flocon, .bgd-confetti, .bgd-feuille, .bgd-victoire, .bgd-apparition { animation: none !important; }
  .bgd-confetti { display: none; }
}
`;

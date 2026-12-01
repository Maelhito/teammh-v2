"use client";

/**
 * 🎄 Bingo de décembre — la petite cloche en haut à droite de l'accueil
 * (éphémère, voir lib/bingo-decembre.ts). Elle n'est rendue qu'en décembre.
 */

import { useEffect, useRef, useState } from "react";
import { EVENEMENT_OUVRIR } from "./BingoDecembre";

const CLE_VUE = "bingo-decembre-cloche-vue";

export default function ClocheBingo() {
  const [ouverte, setOuverte] = useState(false);
  // Pastille affichée tant que la cliente n'a pas ouvert la cloche sur cet appareil.
  const [nonLue, setNonLue] = useState(false);
  const zone = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try { setNonLue(localStorage.getItem(CLE_VUE) !== "1"); } catch { setNonLue(true); }
  }, []);

  useEffect(() => {
    if (!ouverte) return;
    function dehors(e: MouseEvent | TouchEvent) {
      if (zone.current && !zone.current.contains(e.target as Node)) setOuverte(false);
    }
    document.addEventListener("mousedown", dehors);
    document.addEventListener("touchstart", dehors);
    return () => {
      document.removeEventListener("mousedown", dehors);
      document.removeEventListener("touchstart", dehors);
    };
  }, [ouverte]);

  function basculer() {
    setOuverte((o) => !o);
    if (nonLue) {
      setNonLue(false);
      try { localStorage.setItem(CLE_VUE, "1"); } catch { /* navigation privée */ }
    }
  }

  function voirLeBingo() {
    setOuverte(false);
    window.dispatchEvent(new Event(EVENEMENT_OUVRIR));
  }

  return (
    <div ref={zone} style={{ position: "relative" }}>
      <button
        onClick={basculer}
        aria-label="Notifications"
        aria-expanded={ouverte}
        className={nonLue ? "bgd-cloche-sonne" : undefined}
        style={{ position: "relative", width: 36, height: 36, borderRadius: "50%", backgroundColor: "rgba(0,0,0,0.18)", border: "none", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", WebkitTapHighlightColor: "transparent" }}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#F5F5F0" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {nonLue && (
          <span style={{ position: "absolute", top: 5, right: 6, width: 9, height: 9, borderRadius: "50%", backgroundColor: "#4ADE80", border: "2px solid #B22222" }} />
        )}
      </button>

      {ouverte && (
        <div
          role="dialog"
          style={{ position: "absolute", top: 44, right: -6, width: 272, backgroundColor: "#141414", border: "1px solid #2a2a2a", borderRadius: 16, padding: 14, boxShadow: "0 14px 40px rgba(0,0,0,0.55)", zIndex: 60 }}
        >
          <p className="font-body" style={{ fontSize: "0.6rem", fontWeight: 700, color: "#666", letterSpacing: "0.08em", margin: "0 0 8px" }}>
            NOTIFICATIONS
          </p>
          <div style={{ borderRadius: 12, padding: "12px 12px 10px", background: "linear-gradient(140deg, #3d0909 0%, #B22222 100%)" }}>
            <p className="font-title" style={{ fontSize: "1.15rem", color: "#FFF", letterSpacing: "0.04em", margin: 0 }}>
              🎄 BINGO DE DÉCEMBRE
            </p>
            <p className="font-body" style={{ fontSize: "0.76rem", color: "rgba(255,255,255,0.9)", lineHeight: 1.45, margin: "6px 0 10px" }}>
              25 défis à relever tout le mois, dans l&apos;ordre que tu veux. La première qui complète toute la grille gagne 1 mois offert sur son prochain renouvellement !
            </p>
            <button
              onClick={voirLeBingo}
              className="font-body"
              style={{ width: "100%", padding: "9px", borderRadius: 9, backgroundColor: "#FFF", border: "none", color: "#8B0000", fontSize: "0.8rem", fontWeight: 800, cursor: "pointer" }}
            >
              Voir mon bingo →
            </button>
          </div>
        </div>
      )}

      <style>{`
        .bgd-cloche-sonne svg { animation: bgd-sonne 2.4s ease-in-out infinite; transform-origin: 50% 10%; }
        @keyframes bgd-sonne { 0%, 70%, 100% { transform: rotate(0); } 75% { transform: rotate(14deg); } 80% { transform: rotate(-12deg); } 85% { transform: rotate(8deg); } 90% { transform: rotate(-5deg); } }
        @media (prefers-reduced-motion: reduce) { .bgd-cloche-sonne svg { animation: none; } }
      `}</style>
    </div>
  );
}

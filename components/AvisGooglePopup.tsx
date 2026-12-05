"use client";

import { useEffect, useState } from "react";
import { GOOGLE_REVIEW_URL } from "@/lib/avis-google-campagne";

/**
 * ⭐ Pop-up de la campagne avis Google (3 jours, voir lib/avis-google-campagne.ts).
 *
 * - S'ouvre au plus une fois par jour (« Plus tard » le referme jusqu'au lendemain).
 * - Ne revient plus une fois que la cliente a cliqué sur le lien.
 * - Jamais pour une cliente qui a déjà répondu au badge avis Google J+60 :
 *   soit elle est déjà passée par Google, soit elle a dit que ça n'allait pas.
 */
const CLE_CLIQUE = "avis_google_campagne_2026_12_clique";
const CLE_JOUR = "avis_google_campagne_2026_12_vu_le";

export default function AvisGooglePopup({ jour }: { jour: string }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (localStorage.getItem(CLE_CLIQUE)) return;
      if (localStorage.getItem(CLE_JOUR) === jour) return;
    } catch {
      return;
    }
    let annule = false;
    fetch("/api/avis-google")
      .then((r) => (r.ok ? r.json() : { responded: true }))
      .then((d) => {
        if (annule || d.responded) return;
        try { localStorage.setItem(CLE_JOUR, jour); } catch {}
        setVisible(true);
      })
      .catch(() => {});
    return () => { annule = true; };
  }, [jour]);

  if (!visible) return null;

  return (
    <div
      onClick={() => setVisible(false)}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.8)", zIndex: 500, display: "flex", alignItems: "center", justifyContent: "center", padding: 24 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        style={{ maxWidth: 360, width: "100%", background: "#161616", border: "1px solid rgba(255,255,255,0.08)", borderRadius: 20, overflow: "hidden", textAlign: "center" }}
      >
        <div style={{ background: "linear-gradient(135deg, #B22222 0%, #8B0000 100%)", padding: "26px 22px 22px" }}>
          <p style={{ fontSize: 30, margin: 0, letterSpacing: 4 }}>⭐⭐⭐⭐⭐</p>
          <h2 className="font-body" style={{ color: "#FFFFFF", fontSize: 20, fontWeight: 700, margin: "12px 0 0", lineHeight: 1.3 }}>
            Partage ton avis sur Google
          </h2>
        </div>
        <div style={{ padding: "20px 22px 22px" }}>
          <p className="font-body" style={{ color: "#FFFFFF", fontSize: 14.5, lineHeight: 1.55, margin: "0 0 20px" }}>
            Ça nous aide beaucoup 🙏
          </p>
          <a
            href={GOOGLE_REVIEW_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              try { localStorage.setItem(CLE_CLIQUE, "1"); } catch {}
              setVisible(false);
            }}
            className="font-body"
            style={{ display: "block", width: "100%", padding: "14px 0", background: "#B22222", borderRadius: 12, color: "#FFFFFF", fontSize: 14, fontWeight: 700, letterSpacing: "0.04em", textDecoration: "none" }}
          >
            LAISSER MON AVIS
          </a>
          <button
            onClick={() => setVisible(false)}
            className="font-body"
            style={{ marginTop: 10, width: "100%", padding: "10px 0", background: "transparent", border: "none", color: "rgba(255,255,255,0.55)", fontSize: 13, cursor: "pointer" }}
          >
            Plus tard
          </button>
        </div>
      </div>
    </div>
  );
}

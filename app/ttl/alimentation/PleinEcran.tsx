"use client";

import { useEffect } from "react";
import { ttlColors } from "@/lib/ttl-theme";

/** Fenêtre plein écran par-dessus l'onglet (calculateur, journée du batch cooking…). */
export default function PleinEcran({ titre, onClose, children }: { titre: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const precedent = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const clavier = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", clavier);
    return () => {
      document.body.style.overflow = precedent;
      window.removeEventListener("keydown", clavier);
    };
  }, [onClose]);

  return (
    <div role="dialog" aria-modal="true" aria-label={titre} style={{ position: "fixed", inset: 0, zIndex: 300, background: ttlColors.bg, overflowY: "auto", WebkitOverflowScrolling: "touch" }}>
      <div style={{ maxWidth: 480, margin: "0 auto", padding: "0 16px 40px" }}>
        <div style={{ position: "sticky", top: 0, zIndex: 2, background: ttlColors.bg, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "14px 0", paddingTop: "max(14px, env(safe-area-inset-top))" }}>
          <p className="font-body" style={{ color: ttlColors.text, fontSize: 17, fontWeight: 800, margin: 0 }}>{titre}</p>
          <button onClick={onClose} aria-label="Fermer" style={{ width: 44, height: 44, borderRadius: "50%", border: "none", background: ttlColors.control, color: ttlColors.text, fontSize: 18, cursor: "pointer" }}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

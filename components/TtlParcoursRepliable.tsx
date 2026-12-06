"use client";

import { useEffect, useState } from "react";
import { ttlColors } from "@/lib/ttl-theme";

const CLE = "ttl-parcours-ouvert";

/**
 * « Mon parcours » de l'accueil TTL. Une fois le parcours fini à 100 % (et sans
 * nouveau module à faire), il se replie pour remonter le reste de l'accueil ; un
 * petit bouton entre le titre et le compteur l'ouvre ou le referme. Le choix de
 * la cliente est gardé sur son téléphone.
 */
export default function TtlParcoursRepliable({ termine, count, children }: { termine: boolean; count: string; children: React.ReactNode }) {
  const [ouvert, setOuvert] = useState(!termine);

  useEffect(() => {
    if (!termine) { setOuvert(true); return; }
    setOuvert(localStorage.getItem(CLE) === "1");
  }, [termine]);

  function basculer() {
    setOuvert((o) => {
      localStorage.setItem(CLE, o ? "0" : "1");
      return !o;
    });
  }

  return (
    <div id="parcours" style={{ scrollMarginTop: 20, marginBottom: 22 }}>
      <div
        className="font-body"
        style={{
          color: ttlColors.offWhite, fontSize: 15, letterSpacing: "1.5px", margin: "22px 0 12px", paddingLeft: 10,
          borderLeft: `3px solid ${ttlColors.redBright}`, display: "flex", alignItems: "center", gap: 10, fontWeight: 700,
        }}
      >
        <span>Mon parcours</span>
        {termine && (
          <button
            onClick={basculer}
            aria-expanded={ouvert}
            className="font-body"
            style={{ background: ttlColors.chip, border: `1px solid ${ttlColors.chipBorder}`, color: ttlColors.text, borderRadius: 20, padding: "3px 10px", fontSize: 11.5, fontWeight: 700, letterSpacing: 0, cursor: "pointer" }}
          >
            {ouvert ? "Masquer ▴" : "Afficher ▾"}
          </button>
        )}
        <span style={{ marginLeft: "auto", color: ttlColors.muted, fontSize: 11, letterSpacing: 0, fontWeight: 400 }}>{count}</span>
      </div>
      {ouvert && children}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ttlColors } from "@/lib/ttl-theme";
import { TTL_ANNONCE_TYPES, type TtlAnnonce } from "@/lib/ttl-annonces";

const CLE_VUE = "ttl_annonce_vue";

/**
 * Mini bandeau « nouvelles recettes / nouveaux plans » en haut de l'accueil TTL, publié par
 * Julie (Admin → TTL → Nutrition). Il disparaît dès que la cliente l'ouvre ou le ferme, et de
 * toute façon à la date de fin choisie.
 */
export default function TtlBandeauAnnonce({ annonce }: { annonce: Pick<TtlAnnonce, "id" | "type" | "message"> }) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let vue: string | null = null;
    try { vue = localStorage.getItem(CLE_VUE); } catch {}
    setVisible(vue !== annonce.id);
  }, [annonce.id]);

  function marquerVue() {
    try { localStorage.setItem(CLE_VUE, annonce.id); } catch {}
  }

  if (!visible) return null;
  const { emoji, href } = TTL_ANNONCE_TYPES[annonce.type];

  return (
    <div className="ttl-annonce" role="status" style={{ display: "flex", alignItems: "center", background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderLeft: `3px solid ${ttlColors.red}`, borderRadius: 12, marginBottom: 16 }}>
      <Link href={href} onClick={marquerVue} className="font-body" style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10, padding: "12px 0 12px 14px", textDecoration: "none" }}>
        <span aria-hidden style={{ fontSize: 17, lineHeight: 1 }}>{emoji}</span>
        <span style={{ flex: 1, minWidth: 0, color: ttlColors.text, fontSize: 13, fontWeight: 600, lineHeight: 1.35, overflowWrap: "anywhere" }}>{annonce.message}</span>
        <span style={{ color: ttlColors.redBright, fontSize: 13, fontWeight: 700, whiteSpace: "nowrap" }}>Voir ›</span>
      </Link>
      <button type="button" aria-label="Fermer" onClick={() => { marquerVue(); setVisible(false); }} style={{ alignSelf: "stretch", width: 44, minHeight: 44, flexShrink: 0, background: "none", border: "none", color: ttlColors.muted, fontSize: 14, cursor: "pointer" }}>✕</button>
      <style>{`
        @keyframes ttl-annonce-entree { from { opacity: 0; transform: translateY(-8px); } }
        .ttl-annonce { animation: ttl-annonce-entree 0.35s ease-out; }
        @media (prefers-reduced-motion: reduce) { .ttl-annonce { animation: none; } }
      `}</style>
    </div>
  );
}

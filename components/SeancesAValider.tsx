"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import type { SeanceAValider } from "@/lib/seance-demarrage";

const CLE_MASQUEES = "seances-a-valider-masquees";

function cleDe(s: SeanceAValider): string {
  return `${s.assignmentId}:${s.gridKey}:${s.demarreeLe}`;
}

function jourLisible(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

/**
 * « Tu as démarré cette séance sans la valider — tu l'as finie ? »
 *
 * La cliente a pu s'entraîner jusqu'au bout puis fermer l'app sans appuyer sur
 * « Terminer la séance » : sans ce rappel, la séance ne comptait nulle part et
 * le coach ne la voyait pas. « Oui » la valide exactement comme le bouton de fin
 * de séance ; « Non » la masque sur cet appareil.
 */
export default function SeancesAValider({ seances }: { seances: SeanceAValider[] }) {
  const router = useRouter();
  const [masquees, setMasquees] = useState<string[] | null>(null);
  const [enCours, setEnCours] = useState<string | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    try { setMasquees(JSON.parse(localStorage.getItem(CLE_MASQUEES) ?? "[]")); } catch { setMasquees([]); }
  }, []);

  // Rien avant d'avoir lu les séances masquées : sinon l'encart clignote.
  if (masquees === null) return null;
  const visibles = seances.filter((s) => !masquees.includes(cleDe(s)));
  if (!visibles.length) return null;

  function masquer(s: SeanceAValider) {
    const suivantes = [...(masquees ?? []), cleDe(s)].slice(-50);
    setMasquees(suivantes);
    try { localStorage.setItem(CLE_MASQUEES, JSON.stringify(suivantes)); } catch {}
  }

  async function valider(s: SeanceAValider) {
    setEnCours(cleDe(s));
    setErreur(null);
    try {
      const res = await fetch("/api/entrainement/terminer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignmentId: s.assignmentId, gridKey: s.gridKey }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success !== true) throw new Error();
      router.refresh();
    } catch {
      setErreur("La validation n'est pas passée. Vérifie ta connexion et réessaie.");
    }
    setEnCours(null);
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
      {visibles.map((s) => {
        const occupe = enCours === cleDe(s);
        return (
          <div key={cleDe(s)} style={{ backgroundColor: "#111111", border: "1px solid rgba(178,34,34,0.45)", borderRadius: 14, padding: "14px 16px" }}>
            <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "#B22222", letterSpacing: "0.1em", margin: "0 0 6px" }}>
              SÉANCE PAS ENCORE VALIDÉE
            </p>
            <p className="font-body" style={{ fontSize: "0.88rem", color: "#FFFFFF", margin: "0 0 12px", lineHeight: 1.45 }}>
              Tu as démarré <strong>{s.nom}</strong> {jourLisible(s.demarreeLe)} sans la valider. Tu l&apos;as terminée ?
            </p>
            <div style={{ display: "flex", gap: 8 }}>
              <button
                onClick={() => valider(s)}
                disabled={occupe}
                style={{ flex: 1, padding: "11px", backgroundColor: occupe ? "#333" : "#B22222", color: "#FFFFFF", border: "none", borderRadius: 10, fontSize: "0.82rem", fontWeight: 700, cursor: occupe ? "not-allowed" : "pointer" }}
              >
                {occupe ? "Validation…" : "✓ Oui, je valide"}
              </button>
              <button
                onClick={() => masquer(s)}
                disabled={occupe}
                style={{ padding: "11px 14px", backgroundColor: "transparent", color: "#FFFFFF", border: "1px solid #2a2a2a", borderRadius: 10, fontSize: "0.82rem", fontWeight: 600, cursor: "pointer" }}
              >
                Non
              </button>
            </div>
          </div>
        );
      })}
      {erreur && <p role="alert" className="font-body" style={{ color: "#FFFFFF", fontSize: "0.8rem", margin: 0 }}>{erreur}</p>}
    </div>
  );
}

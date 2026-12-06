"use client";

import { useEffect, useMemo, useState } from "react";
import { cardStyle, PageHeader } from "../TtlShared";
import { useAdminTheme } from "@/app/admin/ThemeProvider";
import MesureChart from "@/app/mesures/MesureChart";
import { CHAMPS, ecarts, formatEcart, INTERVALLE_JOURS, type Mesure } from "@/lib/mesures";
import type { RappelMesures } from "@/lib/mesures-rappel";

interface ClienteMesures {
  id: string;
  email: string;
  prenom: string | null;
  nom: string | null;
  mesures: Mesure[];
  rappel: RappelMesures;
}

type Filtre = "toutes" | "retard" | "jamais" | "ajour";

const ROUGE = "#B22222";
const VERT = "#10B981";

function labelDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

function nomDe(c: ClienteMesures) {
  return c.prenom || c.nom ? `${c.prenom ?? ""} ${c.nom ?? ""}`.trim() : c.email;
}

function etat(c: ClienteMesures): Exclude<Filtre, "toutes"> {
  if (c.rappel.joursDepuis == null) return "jamais";
  return c.rappel.du ? "retard" : "ajour";
}

/** Une baisse de poids ou de tour est une progression : verte. */
function couleurEcart(v: number | null) {
  return v == null || v === 0 ? "var(--admin-text-muted)" : v < 0 ? VERT : ROUGE;
}

/**
 * Admin TTL → Mesures : où en est chaque cliente avec ses mesures (rappel des
 * 14 jours), ses progrès, et ses courbes en un clic. Lecture seule.
 */
export default function MesuresAdmin() {
  const { theme } = useAdminTheme();
  const [clientes, setClientes] = useState<ClienteMesures[]>([]);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [filtre, setFiltre] = useState<Filtre>("toutes");
  const [ouverte, setOuverte] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/ttl/mesures")
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error ?? "Erreur de chargement");
        setClientes(d.clientes ?? []);
      })
      .catch((e) => setErreur(e instanceof Error ? e.message : "Erreur de chargement"))
      .finally(() => setChargement(false));
  }, []);

  const compte = useMemo(() => {
    const c = { toutes: clientes.length, retard: 0, jamais: 0, ajour: 0 };
    for (const cl of clientes) c[etat(cl)]++;
    return c;
  }, [clientes]);

  // En retard d'abord (la plus en retard en tête), puis jamais mesurées, puis à jour.
  const liste = useMemo(() => {
    const ordre = { retard: 0, jamais: 1, ajour: 2 };
    return clientes
      .filter((c) => filtre === "toutes" || etat(c) === filtre)
      .sort((a, b) => ordre[etat(a)] - ordre[etat(b)] || (b.rappel.joursDepuis ?? 0) - (a.rappel.joursDepuis ?? 0) || nomDe(a).localeCompare(nomDe(b)));
  }, [clientes, filtre]);

  const FILTRES: { id: Filtre; label: string }[] = [
    { id: "toutes", label: `Toutes (${compte.toutes})` },
    { id: "retard", label: `🔴 À relancer (${compte.retard})` },
    { id: "jamais", label: `⚪ Jamais mesurées (${compte.jamais})` },
    { id: "ajour", label: `🟢 À jour (${compte.ajour})` },
  ];

  return (
    <div>
      <PageHeader
        title="Mesures des clientes"
        subtitle={`Rappel sur leur accueil tous les ${INTERVALLE_JOURS} jours, jusqu'à ce qu'elles saisissent leurs mesures. L'historique TTM est inclus.`}
      />

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {FILTRES.map((f) => (
          <button
            key={f.id}
            onClick={() => setFiltre(f.id)}
            style={{
              padding: "7px 12px", borderRadius: 20, fontSize: 12.5, fontWeight: 700, cursor: "pointer",
              border: `1px solid ${filtre === f.id ? ROUGE : "var(--admin-border)"}`,
              background: filtre === f.id ? "rgba(178,34,34,0.15)" : "transparent",
              color: "var(--admin-text)",
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {erreur && <p style={{ color: "#F87171", fontSize: 13 }}>{erreur}</p>}
      {chargement ? (
        <p style={{ color: "var(--admin-text-muted)" }}>Chargement…</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {liste.map((c) => {
            const e = etat(c);
            const poids = ecarts(c.mesures, "poids");
            const taille = ecarts(c.mesures, "tour_taille");
            const derniere = c.mesures.length ? c.mesures[c.mesures.length - 1].date : null;
            const estOuverte = ouverte === c.id;
            return (
              <div key={c.id} style={{ ...cardStyle, padding: 0, overflow: "hidden" }}>
                <button
                  onClick={() => setOuverte(estOuverte ? null : c.id)}
                  disabled={!c.mesures.length}
                  style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap", width: "100%", textAlign: "left", background: "transparent", border: "none", padding: "14px 18px", cursor: c.mesures.length ? "pointer" : "default", color: "var(--admin-text)" }}
                >
                  <div style={{ flex: "1 1 180px", minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: 700, fontSize: 14 }}>{nomDe(c)}</p>
                    <p style={{ margin: 0, fontSize: 12, color: "var(--admin-text-muted)" }}>{c.email}</p>
                  </div>

                  <Statut etat={e} jours={c.rappel.joursDepuis} derniere={derniere} />

                  <Chiffre label="Poids" valeur={poids.actuel} unite="kg" ecart={poids.vsDepart} />
                  <Chiffre label="Tour de taille" valeur={taille.actuel} unite="cm" ecart={taille.vsDepart} />

                  <span style={{ fontSize: 12, color: "var(--admin-text-muted)", minWidth: 70, textAlign: "right" }}>
                    {c.mesures.length ? `${c.mesures.length} saisie${c.mesures.length > 1 ? "s" : ""} ${estOuverte ? "▴" : "▾"}` : ""}
                  </span>
                </button>

                {estOuverte && (
                  <div style={{ borderTop: "1px solid var(--admin-border)", padding: "16px 18px", display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: 16 }}>
                    {CHAMPS.filter(({ champ }) => c.mesures.some((m) => m[champ] != null)).map(({ champ, label, unite }) => (
                      <div key={champ}>
                        <p style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 700 }}>{label}</p>
                        <MesureChart mesures={c.mesures} champ={champ} unite={unite} clair={theme === "light"} />
                      </div>
                    ))}
                    <Historique mesures={c.mesures} />
                  </div>
                )}
              </div>
            );
          })}
          {liste.length === 0 && (
            <p style={{ color: "var(--admin-text-muted)", fontStyle: "italic" }}>Aucune cliente ici.</p>
          )}
        </div>
      )}
    </div>
  );
}

function Statut({ etat, jours, derniere }: { etat: Exclude<Filtre, "toutes">; jours: number | null; derniere: string | null }) {
  const style = {
    retard: { fond: "rgba(178,34,34,0.15)", bord: ROUGE, texte: `🔴 En retard · ${jours} j` },
    jamais: { fond: "transparent", bord: "var(--admin-border)", texte: "⚪ Jamais mesurée" },
    ajour: { fond: "rgba(16,185,129,0.12)", bord: VERT, texte: `🟢 À jour · il y a ${jours} j` },
  }[etat];
  return (
    <div style={{ minWidth: 150 }}>
      <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 10, fontSize: 11.5, fontWeight: 700, background: style.fond, border: `1px solid ${style.bord}` }}>
        {style.texte}
      </span>
      {derniere && <p style={{ margin: "3px 0 0", fontSize: 11.5, color: "var(--admin-text-muted)" }}>Dernière : {labelDate(derniere)}</p>}
    </div>
  );
}

function Chiffre({ label, valeur, unite, ecart }: { label: string; valeur: number | null; unite: string; ecart: number | null }) {
  return (
    <div style={{ minWidth: 110 }}>
      <p style={{ margin: 0, fontSize: 11, color: "var(--admin-text-muted)", textTransform: "uppercase", letterSpacing: "0.04em" }}>{label}</p>
      <p style={{ margin: 0, fontSize: 15, fontWeight: 800 }}>{valeur != null ? `${valeur} ${unite}` : "—"}</p>
      {ecart != null && <p style={{ margin: 0, fontSize: 11.5, color: couleurEcart(ecart) }}>{formatEcart(ecart, unite)} depuis le départ</p>}
    </div>
  );
}

function Historique({ mesures }: { mesures: Mesure[] }) {
  const lignes = [...mesures].reverse();
  const cellule: React.CSSProperties = { padding: "6px 8px", borderBottom: "1px solid var(--admin-border)", textAlign: "right", whiteSpace: "nowrap" };
  return (
    <div style={{ gridColumn: "1 / -1", overflowX: "auto" }}>
      <p style={{ margin: "0 0 6px", fontSize: 13, fontWeight: 700 }}>Historique</p>
      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
        <thead>
          <tr style={{ color: "var(--admin-text-muted)" }}>
            <th style={{ ...cellule, textAlign: "left" }}>Date</th>
            {CHAMPS.map(({ champ, label, unite }) => <th key={champ} style={cellule}>{label} ({unite})</th>)}
          </tr>
        </thead>
        <tbody>
          {lignes.map((m) => (
            <tr key={m.id}>
              <td style={{ ...cellule, textAlign: "left" }}>{labelDate(m.date)}</td>
              {CHAMPS.map(({ champ }) => <td key={champ} style={cellule}>{m[champ] ?? "—"}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

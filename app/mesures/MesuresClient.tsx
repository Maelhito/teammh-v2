"use client";

import { useEffect, useState } from "react";
import {
  CHAMPS, INTERVALLE_JOURS, ecarts, formatEcart, prochaineMesure, trierParDate,
  type Mesure, type MesureChamp,
} from "@/lib/mesures";
import { MESURES_PALETTES, type MesuresVariante } from "@/lib/mesures-theme";
import MesureChart from "./MesureChart";
import PhotosSection from "./PhotosSection";

type Onglet = "mesures" | "photos";

function labelDate(iso: string) {
  return new Date(iso + "T00:00:00").toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });
}

/**
 * Écran « Mes mesures ». La même interface sert TTM (`/mesures`) et TTL
 * (`/ttl/mesures`) : seules les couleurs changent avec `variante`.
 */
export default function MesuresClient({ variante = "ttm" }: { variante?: MesuresVariante }) {
  const P = MESURES_PALETTES[variante];
  const carte: React.CSSProperties = {
    backgroundColor: P.carte,
    border: `1px solid ${P.carteBordure}`,
    borderRadius: 16,
    padding: "16px 18px",
  };
  /** Une baisse (poids, tours) est une progression : verte. */
  const couleurEcart = (v: number | null) => (v === null || v === 0 ? P.texteFaible : v < 0 ? P.ok : P.hausse);
  const [onglet, setOnglet] = useState<Onglet>("mesures");
  const [mesures, setMesures] = useState<Mesure[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [formOuvert, setFormOuvert] = useState(false);
  const [histoOuvert, setHistoOuvert] = useState(false);
  const [ficheOuverte, setFicheOuverte] = useState(false);
  /** Saisie en cours de correction (null = nouvelle saisie du jour) */
  const [edition, setEdition] = useState<Mesure | null>(null);

  async function charger() {
    try {
      const res = await fetch("/api/mesures");
      const d = await res.json().catch(() => ({}));
      if (res.ok) setMesures(d.mesures ?? []);
      else setMsg({ type: "err", text: d.error ?? "Impossible de charger tes mesures." });
    } catch {
      setMsg({ type: "err", text: "Erreur réseau : mesures non chargées." });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { charger(); }, []);

  /** Nouvelle saisie : formulaire vide, daté d'aujourd'hui par le serveur */
  function ouvrirNouvelle() {
    setForm({});
    setEdition(null);
    setFormOuvert(true);
    setMsg(null);
  }

  /**
   * Correction de la dernière saisie validée : on repart de ses valeurs et on
   * garde sa date, pour remplacer cette ligne au lieu d'en créer une nouvelle.
   */
  function ouvrirCorrection(m: Mesure) {
    const f: Record<string, string> = { date: m.date, note: m.note ?? "" };
    for (const { champ } of CHAMPS) f[champ] = m[champ] != null ? String(m[champ]) : "";
    setForm(f);
    setEdition(m);
    setFormOuvert(true);
    setMsg(null);
  }

  async function enregistrer() {
    setSaving(true);
    setMsg(null);
    try {
      const res = await fetch("/api/mesures", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        setMsg({
          type: "ok",
          text: edition ? `✓ Mesures du ${labelDate(edition.date)} corrigées.` : "✓ Mesures enregistrées.",
        });
        setForm({});
        setEdition(null);
        setFormOuvert(false);
        await charger();
      } else {
        setMsg({ type: "err", text: d.error ?? "Tes mesures n'ont pas été enregistrées." });
      }
    } catch {
      setMsg({ type: "err", text: "Erreur réseau : rien n'a été enregistré, réessaie." });
    } finally {
      setSaving(false);
    }
  }

  const prochaine = prochaineMesure(mesures);
  const historique = trierParDate(mesures).slice().reverse();

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 16px" }}>
      {/* Onglets */}
      <div style={{ display: "flex", gap: 8 }}>
        {([["mesures", "Mesures"], ["photos", "Photos"]] as [Onglet, string][]).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setOnglet(id)}
            style={{
              flex: 1, padding: "10px 0", borderRadius: 10,
              border: `1px solid ${onglet === id ? P.rouge : P.champBordure}`,
              backgroundColor: onglet === id ? P.ongletActifFond : P.carte,
              color: onglet === id ? P.texte : P.texteFaible,
              fontSize: "0.82rem", fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
            }}
          >
            {label}
          </button>
        ))}
      </div>

      {onglet === "photos" ? (
        <PhotosSection variante={variante} />
      ) : loading ? (
        <div style={{ ...carte, textAlign: "center", color: P.texteFaible, fontSize: "0.8rem" }}>Chargement…</div>
      ) : (
        <>
          {/* Prochaine mesure */}
          <div style={{ ...carte, background: P.bandeau, border: "none" }}>
            {!prochaine ? (
              <>
                <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "rgba(255,255,255,0.6)", letterSpacing: "0.08em", margin: 0 }}>
                  PREMIÈRE MESURE
                </p>
                <p className="font-body" style={{ fontSize: "0.95rem", fontWeight: 700, color: "#fff", margin: "3px 0 0" }}>
                  Prends ton point de départ
                </p>
                <p className="font-body" style={{ fontSize: "0.72rem", color: "rgba(255,255,255,0.7)", margin: "3px 0 0" }}>
                  C&apos;est la référence de toute ta progression.
                </p>
              </>
            ) : (
              <>
                <p className="font-body" style={{ fontSize: "0.63rem", fontWeight: 700, color: "rgba(255,255,255,0.6)", letterSpacing: "0.08em", margin: 0 }}>
                  PROCHAINE MESURE
                </p>
                <p className="font-body" style={{ fontSize: "0.95rem", fontWeight: 700, color: "#fff", margin: "3px 0 0" }}>
                  {prochaine.joursRestants > 0
                    ? `Dans ${prochaine.joursRestants} jour${prochaine.joursRestants > 1 ? "s" : ""}`
                    : "C'est le moment !"}
                </p>
                <p className="font-body" style={{ fontSize: "0.72rem", color: "rgba(255,255,255,0.7)", margin: "3px 0 0" }}>
                  Toutes les {INTERVALLE_JOURS} jours · le matin à jeun, dans les mêmes conditions.
                </p>
              </>
            )}
          </div>

          {/* Boutons : nouvelle saisie, et correction de la dernière saisie */}
          {!formOuvert && (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <button
                onClick={() => setFicheOuverte(true)}
                style={{
                  padding: "12px 0", borderRadius: 12, border: `1px solid ${P.rouge}`, backgroundColor: "transparent",
                  color: P.texte, fontSize: "0.85rem", fontWeight: 700, cursor: "pointer",
                  fontFamily: "inherit", letterSpacing: "0.03em",
                }}
              >
                Comment prendre mes mesures
              </button>
              <button
                onClick={ouvrirNouvelle}
                style={{
                  padding: "14px 0", borderRadius: 12, border: "none", backgroundColor: P.rouge,
                  color: "#fff", fontSize: "0.9rem", fontWeight: 700, cursor: "pointer",
                  fontFamily: "inherit", letterSpacing: "0.03em",
                }}
              >
                + Saisir mes mesures
              </button>
              {historique[0] && (
                <button
                  onClick={() => ouvrirCorrection(historique[0])}
                  style={{
                    padding: "11px 0", borderRadius: 12, border: `1px solid ${P.champBordure}`, backgroundColor: P.carte,
                    color: P.texteDoux, fontSize: "0.78rem", fontWeight: 700, cursor: "pointer",
                    fontFamily: "inherit",
                  }}
                >
                  ✎ Corriger ma saisie du {labelDate(historique[0].date)}
                </button>
              )}
            </div>
          )}

          {/* Formulaire */}
          {formOuvert && (
            <div style={{ ...carte, border: edition ? `1px solid ${P.rouge}` : carte.border }}>
              {/* Sans la ligne d'explication (cas hors correction), le titre porte lui-même l'espace avant les champs. */}
              <p className="font-body" style={{ fontSize: "0.82rem", fontWeight: 700, color: P.texte, margin: edition ? "0 0 4px" : "0 0 14px" }}>
                {edition ? `Corriger mes mesures du ${labelDate(edition.date)}` : "Mes mesures du jour"}
              </p>
              {edition && (
                <p className="font-body" style={{ fontSize: "0.72rem", color: P.texteFaible, margin: "0 0 14px" }}>
                  Modifie ce qui est faux et enregistre : la saisie de cette date est remplacée.
                </p>
              )}

              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {CHAMPS.map(({ champ, label, unite, placeholder }) => (
                  <div key={champ} style={{ display: "flex", alignItems: "center", gap: 10 }}>
                    <label style={{ flex: 1, fontSize: "0.8rem", color: P.texteDoux }}>{label}</label>
                    <input
                      type="text"
                      inputMode="decimal"
                      value={form[champ] ?? ""}
                      onChange={(e) => { setForm((f) => ({ ...f, [champ]: e.target.value })); setMsg(null); }}
                      placeholder={placeholder}
                      style={{
                        width: 90, backgroundColor: P.champ, border: `1px solid ${P.champBordure}`,
                        borderRadius: 9, padding: "9px 11px", color: P.texte, fontSize: "0.85rem",
                        outline: "none", textAlign: "right", fontFamily: "inherit",
                      }}
                    />
                    <span style={{ width: 22, fontSize: "0.75rem", color: P.texteFaible }}>{unite}</span>
                  </div>
                ))}
              </div>

              {msg && (
                <p style={{ fontSize: "0.75rem", margin: "12px 0 0", color: msg.type === "ok" ? P.ok : P.erreur }}>
                  {msg.text}
                </p>
              )}

              <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
                <button
                  onClick={() => { setFormOuvert(false); setForm({}); setEdition(null); setMsg(null); }}
                  style={{ flex: 1, padding: "12px 0", borderRadius: 10, border: `1px solid ${P.champBordure}`, backgroundColor: P.champ, color: P.texteDoux, fontSize: "0.82rem", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
                >
                  Annuler
                </button>
                <button
                  onClick={enregistrer}
                  disabled={saving}
                  style={{ flex: 2, padding: "12px 0", borderRadius: 10, border: "none", backgroundColor: saving ? P.texteFaible : P.rouge, color: "#fff", fontSize: "0.82rem", fontWeight: 700, cursor: saving ? "not-allowed" : "pointer", fontFamily: "inherit" }}
                >
                  {saving ? "Enregistrement…" : edition ? "Enregistrer la correction" : "Enregistrer"}
                </button>
              </div>
            </div>
          )}

          {msg && !formOuvert && (
            <p style={{ fontSize: "0.75rem", margin: 0, color: msg.type === "ok" ? P.ok : P.erreur }}>{msg.text}</p>
          )}

          {/* Indicateurs clés */}
          {mesures.length > 0 && (
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              {CHAMPS.filter((c) => c.cle).map(({ champ, label, unite }) => {
                const e = ecarts(mesures, champ);
                return (
                  <div key={champ} style={carte}>
                    <p style={{ fontSize: "0.68rem", color: P.texteFaible, margin: 0, textTransform: "uppercase", letterSpacing: "0.05em", fontWeight: 700 }}>
                      {label}
                    </p>
                    <p className="font-title" style={{ fontSize: "1.5rem", color: P.texte, margin: "6px 0 0", lineHeight: 1 }}>
                      {e.actuel ?? "—"}
                      <span style={{ fontSize: "0.8rem", color: P.texteFaible, marginLeft: 4 }}>{e.actuel != null ? unite : ""}</span>
                    </p>
                    <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 2 }}>
                      <span style={{ fontSize: "0.68rem", color: couleurEcart(e.vsPrecedent) }}>
                        {formatEcart(e.vsPrecedent, unite)} <span style={{ color: P.texteTresFaible }}>vs précédent</span>
                      </span>
                      <span style={{ fontSize: "0.68rem", color: couleurEcart(e.vsDepart) }}>
                        {formatEcart(e.vsDepart, unite)} <span style={{ color: P.texteTresFaible }}>depuis le départ</span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Courbes */}
          {mesures.length >= 2 && CHAMPS.filter((c) => c.cle).map(({ champ, label, unite }) => (
            <div key={champ} style={carte}>
              <p className="font-body" style={{ fontSize: "0.8rem", fontWeight: 700, color: P.texte, margin: "0 0 10px" }}>
                Évolution · {label}
              </p>
              <MesureChart mesures={mesures} champ={champ as MesureChamp} unite={unite} palette={variante === "ttl" ? P : undefined} />
            </div>
          ))}

          {/* Historique — repliable */}
          {historique.length > 0 && (
            <div style={carte}>
              <button
                onClick={() => setHistoOuvert((o) => !o)}
                style={{
                  width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
                  background: "none", border: "none", padding: 0, cursor: "pointer",
                  fontFamily: "inherit", textAlign: "left",
                }}
              >
                <span className="font-body" style={{ fontSize: "0.8rem", fontWeight: 700, color: P.texte }}>
                  Historique <span style={{ color: P.texteFaible, fontWeight: 400 }}>({historique.length})</span>
                </span>
                <span style={{ fontSize: "0.7rem", color: P.texteFaible }}>{histoOuvert ? "▲" : "▼"}</span>
              </button>

              <div style={{ display: histoOuvert ? "flex" : "none", flexDirection: "column", gap: 10, marginTop: 12 }}>
                {historique.map((m) => (
                  <div key={m.id} style={{ borderBottom: `1px solid ${P.carteBordure}`, paddingBottom: 10 }}>
                    <p style={{ fontSize: "0.74rem", color: P.texteDoux, margin: "0 0 4px", fontWeight: 700 }}>
                      {labelDate(m.date)}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px" }}>
                      {CHAMPS.filter(({ champ }) => m[champ] != null).map(({ champ, label, unite }) => (
                        <span key={champ} style={{ fontSize: "0.72rem", color: P.texteFaible }}>
                          {label} <span style={{ color: P.texte, fontWeight: 700 }}>{String(m[champ])}</span> {unite}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      {ficheOuverte && (
        <div
          onClick={() => setFicheOuverte(false)}
          style={{
            position: "fixed", inset: 0, zIndex: 100, backgroundColor: "rgba(0,0,0,0.88)",
            overflowY: "auto", padding: "16px 12px", display: "flex", flexDirection: "column", alignItems: "center",
          }}
        >
          <button
            onClick={() => setFicheOuverte(false)}
            aria-label="Fermer"
            style={{
              alignSelf: "flex-end", marginBottom: 10, padding: "8px 16px", borderRadius: 10,
              border: `1px solid ${P.champBordure}`, backgroundColor: P.carte, color: P.texte,
              fontSize: "0.8rem", fontWeight: 700, cursor: "pointer", fontFamily: "inherit",
            }}
          >
            Fermer ✕
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/guides/prise-de-mensurations.webp"
            alt="Comment prendre mes mesures : tour de poitrine, tour de taille, tour de hanche"
            onClick={(e) => e.stopPropagation()}
            style={{ width: "100%", maxWidth: 520, height: "auto", borderRadius: 12 }}
          />
        </div>
      )}
    </div>
  );
}

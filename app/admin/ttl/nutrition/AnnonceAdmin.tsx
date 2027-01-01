"use client";

import { useEffect, useState } from "react";
import { cardStyle, inputStyle } from "../TtlShared";
import { TTL_ANNONCE_DUREE_DEFAUT, TTL_ANNONCE_DUREES, TTL_ANNONCE_MESSAGE_MAX, TTL_ANNONCE_TYPES, type TtlAnnonce, type TtlAnnonceType } from "@/lib/ttl-annonces";

const TYPES = Object.keys(TTL_ANNONCE_TYPES) as TtlAnnonceType[];
const pluriel = (n: number) => `${n} cliente${n > 1 ? "s" : ""}`;

/** Julie prévient les clientes : mini bandeau sur leur accueil, et notification si elle le veut. */
export default function AnnonceAdmin() {
  const [annonce, setAnnonce] = useState<TtlAnnonce | null>(null);
  const [nb, setNb] = useState<{ clientes: number; push: number } | null>(null);
  const [type, setType] = useState<TtlAnnonceType>("recettes");
  const [message, setMessage] = useState(TTL_ANNONCE_TYPES.recettes.message);
  const [jours, setJours] = useState<number>(TTL_ANNONCE_DUREE_DEFAUT);
  const [push, setPush] = useState(true);
  const [enCours, setEnCours] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [succes, setSucces] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/admin/ttl/annonces")
      .then((r) => r.json())
      .then((d) => {
        if (d.error) { setError(d.error); return; }
        setAnnonce(d.annonce);
        setNb({ clientes: d.nbClientes, push: d.nbPush });
      })
      .catch(() => setError("Erreur de chargement"));
  }, []);

  function choisirType(t: TtlAnnonceType) {
    // On ne remplace le texte que si Julie ne l'a pas personnalisé.
    if (!message.trim() || message === TTL_ANNONCE_TYPES[type].message) setMessage(TTL_ANNONCE_TYPES[t].message);
    setType(t);
  }

  async function appeler(method: "POST" | "DELETE", corps?: object): Promise<{ annonce?: TtlAnnonce } | null> {
    setEnCours(true);
    setError(null);
    setSucces(null);
    try {
      const res = await fetch("/api/admin/ttl/annonces", { method, headers: { "Content-Type": "application/json" }, body: corps ? JSON.stringify(corps) : undefined });
      const d = await res.json();
      if (!res.ok) { setError(d.error ?? "Erreur"); return null; }
      return d;
    } catch {
      setError("Erreur réseau : recharge la page pour voir si l'annonce est partie avant de recommencer");
      return null;
    } finally {
      setEnCours(false);
    }
  }

  async function publier() {
    const envoi = push ? `\n\nUne notification part aussi tout de suite sur le téléphone de ${nb ? pluriel(nb.push) : "celles qui les ont activées"}.` : "";
    if (!confirm(`Afficher ce bandeau sur l'accueil des clientes Time To Live ?\n\n« ${message.trim()} »${envoi}`)) return;
    const d = await appeler("POST", { type, message, jours, push });
    if (!d?.annonce) return;
    setAnnonce(d.annonce);
    setSucces(push ? "✓ Bandeau affiché, notification envoyée" : "✓ Bandeau affiché");
  }

  async function retirer() {
    if (await appeler("DELETE")) { setAnnonce(null); setSucces("✓ Bandeau retiré"); }
  }

  return (
    <div style={{ marginBottom: 36 }}>
      <h2 style={{ fontSize: "1.05rem", fontWeight: 800, color: "var(--admin-text)", margin: "0 0 4px", fontFamily: "system-ui" }}>Prévenir les clientes</h2>
      <p style={{ fontSize: 12, color: "var(--admin-text-muted)", margin: "0 0 12px" }}>
        Une fois tes recettes ou tes plans ajoutés : un petit bandeau s&apos;affiche en haut de leur accueil. Il disparaît dès qu&apos;elles l&apos;ouvrent ou le ferment.
      </p>

      <div style={{ ...cardStyle, maxWidth: 560 }}>
        {annonce && (
          <div style={{ display: "flex", alignItems: "center", gap: 12, paddingBottom: 14, marginBottom: 16, borderBottom: "1px solid var(--admin-border)" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 13, fontWeight: 700, color: "var(--admin-text)", overflowWrap: "anywhere" }}>
                <span style={{ color: "#22C55E" }}>●</span> En ligne : {annonce.message}
              </p>
              <p style={{ margin: "3px 0 0", fontSize: 12, color: "var(--admin-text-muted)" }}>
                Jusqu&apos;au {new Date(annonce.fin_at).toLocaleString("fr-FR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}
              </p>
            </div>
            <button type="button" onClick={retirer} disabled={enCours} style={btn}>Retirer</button>
          </div>
        )}

        <p style={libelle}>Quoi de neuf ?</p>
        <div style={rangee}>
          {TYPES.map((t) => (
            <button key={t} type="button" aria-pressed={t === type} onClick={() => choisirType(t)} style={{ ...btn, ...(t === type ? btnActif : {}) }}>{TTL_ANNONCE_TYPES[t].label}</button>
          ))}
        </div>

        <label htmlFor="annonce-message" style={{ ...libelle, display: "block" }}>Message</label>
        <input id="annonce-message" type="text" value={message} maxLength={TTL_ANNONCE_MESSAGE_MAX} onChange={(e) => setMessage(e.target.value)} style={{ ...inputStyle, marginBottom: 16 }} />

        <p style={libelle}>Affiché pendant</p>
        <div style={rangee}>
          {TTL_ANNONCE_DUREES.map((j) => (
            <button key={j} type="button" aria-pressed={j === jours} onClick={() => setJours(j)} style={{ ...btn, ...(j === jours ? btnActif : {}) }}>{j} jour{j > 1 ? "s" : ""}</button>
          ))}
        </div>

        <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 13, color: "var(--admin-text)", marginBottom: 16 }}>
          <input type="checkbox" checked={push} onChange={(e) => setPush(e.target.checked)} />
          <span>Envoyer aussi une notification sur leur téléphone{nb && <span style={{ color: "var(--admin-text-muted)" }}> ({nb.push} sur {pluriel(nb.clientes)})</span>}</span>
        </label>

        <button type="button" onClick={publier} disabled={enCours || !message.trim()} style={{ ...btn, ...btnActif, padding: "11px 20px", fontSize: 13, opacity: enCours || !message.trim() ? 0.5 : 1 }}>
          {enCours ? "Un instant…" : annonce ? "Remplacer le bandeau" : "Prévenir les clientes"}
        </button>
        {error && <p role="alert" style={{ color: "#F87171", fontSize: 13, margin: "10px 0 0" }}>{error}</p>}
        {succes && <p role="status" style={{ color: "#22C55E", fontSize: 13, margin: "10px 0 0" }}>{succes}</p>}
      </div>
    </div>
  );
}

const libelle: React.CSSProperties = { fontSize: 12, fontWeight: 700, color: "var(--admin-text-muted)", margin: "0 0 6px" };
const rangee: React.CSSProperties = { display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 16 };
const btn: React.CSSProperties = {
  padding: "8px 14px", backgroundColor: "transparent", border: "1px solid var(--admin-border)",
  borderRadius: 8, color: "var(--admin-text-muted)", fontSize: 12, fontWeight: 700, cursor: "pointer",
};
const btnActif: React.CSSProperties = { backgroundColor: "#B22222", borderColor: "#B22222", color: "#fff" };

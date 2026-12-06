"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase";

/**
 * Page de consentement du connecteur Claude. Claude y envoie la personne quand
 * elle ajoute le connecteur TeamMJ : elle se connecte (si besoin) puis autorise
 * Claude à LIRE les mesures de ses clientes. Mêmes couleurs que /login.
 */

const inputStyle: React.CSSProperties = {
  width: "100%",
  backgroundColor: "#1A1A1A",
  border: "1px solid #2A2A2A",
  borderRadius: 12,
  padding: "14px 16px",
  color: "#FFFFFF",
  fontSize: 15,
  outline: "none",
  boxSizing: "border-box",
};

const labelStyle: React.CSSProperties = {
  color: "rgba(255,255,255,0.6)",
  fontSize: 12,
  fontWeight: 600,
  letterSpacing: "0.05em",
  display: "block",
  marginBottom: 6,
};

const boutonStyle = (occupe: boolean): React.CSSProperties => ({
  width: "100%",
  backgroundColor: "#B22222",
  color: "#FFFFFF",
  border: "none",
  borderRadius: 12,
  padding: "16px",
  fontSize: 15,
  fontWeight: 700,
  letterSpacing: "0.05em",
  cursor: occupe ? "not-allowed" : "pointer",
  opacity: occupe ? 0.7 : 1,
  marginTop: 8,
});

export default function ConnecteurClaudePage() {
  const [demande, setDemande] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [saisieEmail, setSaisieEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [occupe, setOccupe] = useState(false);

  useEffect(() => {
    setDemande(new URLSearchParams(window.location.search).get("demande"));
    createSupabaseBrowserClient()
      .auth.getUser()
      .then(({ data }) => setEmail(data.user?.email ?? null));
  }, []);

  async function connexion(e: React.FormEvent) {
    e.preventDefault();
    setOccupe(true);
    setErreur("");
    const { data, error } = await createSupabaseBrowserClient().auth.signInWithPassword({
      email: saisieEmail,
      password: motDePasse,
    });
    setOccupe(false);
    if (error) {
      setErreur("Email ou mot de passe incorrect.");
      return;
    }
    setEmail(data.user?.email ?? null);
  }

  async function autoriser() {
    setOccupe(true);
    setErreur("");
    try {
      const res = await fetch("/api/mcp/oauth/approuver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ demande }),
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok || !d.redirection) {
        setErreur(d.error ?? "Autorisation impossible.");
        setOccupe(false);
        return;
      }
      window.location.href = d.redirection;
    } catch {
      setErreur("Erreur réseau. Réessaie.");
      setOccupe(false);
    }
  }

  async function changerDeCompte() {
    await createSupabaseBrowserClient().auth.signOut();
    setEmail(null);
  }

  return (
    <div
      style={{
        backgroundColor: "#0D0D0D",
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "24px",
      }}
    >
      <div style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ textAlign: "center", marginBottom: 32 }}>
          <h1 style={{ color: "#FFFFFF", fontSize: "2rem", fontWeight: 700, letterSpacing: "0.08em", margin: 0 }}>
            TIME TO MOVE
          </h1>
          <p style={{ color: "rgba(255,255,255,0.4)", marginTop: 8, fontSize: 14 }}>Connecter Claude à TeamMJ</p>
        </div>

        {demande === null && email !== undefined && (
          <p style={{ color: "#F87171", fontSize: 14, textAlign: "center" }}>
            Lien incomplet. Lance la connexion depuis l&apos;app Claude.
          </p>
        )}

        {demande && email === null && (
          <form onSubmit={connexion} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div>
              <label style={labelStyle}>EMAIL</label>
              <input
                type="email"
                value={saisieEmail}
                onChange={(e) => setSaisieEmail(e.target.value)}
                required
                autoComplete="email"
                style={inputStyle}
              />
            </div>
            <div>
              <label style={labelStyle}>MOT DE PASSE</label>
              <input
                type="password"
                value={motDePasse}
                onChange={(e) => setMotDePasse(e.target.value)}
                required
                autoComplete="current-password"
                style={inputStyle}
              />
            </div>
            {erreur && <p style={{ color: "#F87171", fontSize: 13, margin: 0 }}>{erreur}</p>}
            <button type="submit" disabled={occupe} style={boutonStyle(occupe)}>
              {occupe ? "Connexion…" : "SE CONNECTER"}
            </button>
          </form>
        )}

        {demande && email && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ backgroundColor: "#1A1A1A", border: "1px solid #2A2A2A", borderRadius: 12, padding: "16px 18px" }}>
              <p style={{ color: "#FFFFFF", fontSize: 15, fontWeight: 700, margin: "0 0 8px" }}>
                Claude demande l&apos;accès à TeamMJ
              </p>
              <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 13, lineHeight: 1.5, margin: 0 }}>
                Claude pourra <strong style={{ color: "#fff" }}>lire</strong> la liste de tes clientes et leurs mesures
                (poids, tours de taille, hanches, poitrine) pour t&apos;en afficher les courbes.
                Il ne pourra rien modifier ni supprimer.
              </p>
              <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 12, margin: "12px 0 0" }}>
                Connectée en tant que {email}
              </p>
            </div>
            {erreur && <p style={{ color: "#F87171", fontSize: 13, margin: 0 }}>{erreur}</p>}
            <button onClick={autoriser} disabled={occupe} style={boutonStyle(occupe)}>
              {occupe ? "Autorisation…" : "AUTORISER"}
            </button>
            <button
              onClick={changerDeCompte}
              style={{ background: "none", border: "none", color: "rgba(255,255,255,0.5)", fontSize: 13, cursor: "pointer" }}
            >
              Ce n&apos;est pas mon compte
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

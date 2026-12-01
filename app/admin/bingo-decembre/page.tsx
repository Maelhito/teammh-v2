/**
 * 🎄 Bingo de décembre — suivi admin (éphémère, voir lib/bingo-decembre.ts).
 * Les gagnantes de chaque récompense, dans l'ordre chronologique, et la grille
 * de chaque participante. Lecture seule.
 */

import { redirect } from "next/navigation";
import Link from "next/link";
import { createSupabaseAdminClient } from "@/lib/supabase-admin";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { isAdminUser } from "@/lib/is-admin";
import { getFuseau } from "@/lib/temps-serveur";
import { FUSEAU_PAR_DEFAUT } from "@/lib/temps";
import { DEFIS, NB_CASES, RECOMPENSE, TAILLE, calculerBingo, type EtatBingo } from "@/lib/bingo-decembre";
import { lireToutesLesCasesBingo, tableBingoAbsente } from "@/lib/bingo-decembre-serveur";

export const dynamic = "force-dynamic";

interface Participante {
  userId: string;
  nom: string;
  etat: EtatBingo;
}

export default async function BingoDecembreAdmin() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  // Même règle que app/admin/layout.tsx : en local, l'admin est ouvert.
  if (process.env.NODE_ENV !== "development" && !isAdminUser(user)) redirect("/login");

  const fuseau = user ? await getFuseau(user.id) : FUSEAU_PAR_DEFAUT;
  const admin = createSupabaseAdminClient();

  let toutes: Map<string, Record<number, string>>;
  try {
    toutes = await lireToutesLesCasesBingo(admin);
  } catch (e) {
    return (
      <Cadre>
        <div style={{ backgroundColor: "var(--admin-card)", border: "1px solid var(--admin-border)", borderRadius: 12, padding: 20 }}>
          <p style={{ margin: 0, fontWeight: 700 }}>
            {tableBingoAbsente(e) ? "La table du bingo n'existe pas encore." : "Impossible de lire le bingo."}
          </p>
          <p style={{ margin: "6px 0 0", color: "var(--admin-text-muted)", fontSize: 13 }}>
            {tableBingoAbsente(e) ? "Il faut lancer le fichier sql/bingo_decembre.sql dans l'éditeur SQL de Supabase." : String((e as Error)?.message ?? e)}
          </p>
        </div>
      </Cadre>
    );
  }

  const ids = [...toutes.keys()];
  const { data: profils } = ids.length
    ? await admin.from("user_profiles").select("user_id, prenom, nom").in("user_id", ids)
    : { data: [] as { user_id: string; prenom: string | null; nom: string | null }[] };
  const nomDe = new Map((profils ?? []).map((p) => [p.user_id, [p.prenom, p.nom].filter(Boolean).join(" ").trim()]));

  const participantes: Participante[] = ids
    .map((userId) => ({ userId, nom: nomDe.get(userId) || "Sans nom", etat: calculerBingo(toutes.get(userId) ?? {}) }))
    .filter((p) => p.etat.nbCochees > 0)
    .sort((a, b) => b.etat.nbCochees - a.etat.nbCochees || a.nom.localeCompare(b.nom));

  const heure = (iso: string) =>
    new Date(iso).toLocaleString("fr-FR", { timeZone: fuseau, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" });

  // L'unique récompense : la première grille complète.
  const grillesCompletes = participantes
    .filter((p) => p.etat.grilleCompleteLe)
    .sort((a, b) => new Date(a.etat.grilleCompleteLe!).getTime() - new Date(b.etat.grilleCompleteLe!).getTime());

  return (
    <Cadre>
      <p style={{ margin: "0 0 20px", color: "var(--admin-text-muted)", fontSize: 13 }}>
        {participantes.length} participante{participantes.length > 1 ? "s" : ""} · heures affichées dans ton fuseau ({fuseau}), enregistrées par le serveur.
        Une cliente qui décoche une case n&apos;a plus sa grille complète : le classement est toujours celui de l&apos;état actuel.
      </p>

      {/* ── La gagnante ── */}
      <div style={{ backgroundColor: "var(--admin-card)", border: "1px solid var(--admin-border)", borderRadius: 12, padding: "14px 16px", marginBottom: 28, maxWidth: 560 }}>
        <p style={{ margin: "0 0 4px", fontWeight: 700, fontSize: 14 }}>🏆 Grille complète — {RECOMPENSE.replace("ton", "son")}</p>
        <p style={{ margin: "0 0 10px", color: "var(--admin-text-muted)", fontSize: 12 }}>Seule la première remporte la récompense. Les lignes n&apos;en donnent pas.</p>
        {grillesCompletes.length === 0 ? (
          <p style={{ margin: 0, color: "var(--admin-text-muted)", fontSize: 13 }}>Personne n&apos;a encore complété la grille.</p>
        ) : (
          <ol style={{ margin: 0, padding: "0 0 0 20px", fontSize: 13, lineHeight: 1.7 }}>
            {grillesCompletes.map((p, i) => (
              <li key={p.userId} style={{ fontWeight: i === 0 ? 800 : 400 }}>
                {p.nom} — {heure(p.etat.grilleCompleteLe!)}{i === 0 ? " 👑 gagnante" : ""}
              </li>
            ))}
          </ol>
        )}
      </div>

      {/* ── Les grilles ── */}
      <h2 style={{ fontSize: 15, letterSpacing: "0.05em", margin: "0 0 12px" }}>GRILLE DE CHAQUE PARTICIPANTE</h2>
      {participantes.length === 0 && (
        <p style={{ color: "var(--admin-text-muted)", fontSize: 13 }}>Aucune case cochée pour l&apos;instant.</p>
      )}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {participantes.map((p) => {
          const casesEnLigne = new Set(p.etat.lignesCompletes.flatMap((l) => l.cases));
          return (
            <details key={p.userId} style={{ backgroundColor: "var(--admin-card)", border: "1px solid var(--admin-border)", borderRadius: 10, padding: "10px 14px" }}>
              <summary style={{ cursor: "pointer", fontSize: 14, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
                <strong>{p.nom}</strong>
                <span>{p.etat.nbCochees}/{NB_CASES}</span>
                <span style={{ color: "var(--admin-text-muted)" }}>
                  {p.etat.lignesCompletes.length} ligne{p.etat.lignesCompletes.length > 1 ? "s" : ""} complète{p.etat.lignesCompletes.length > 1 ? "s" : ""}
                </span>
                <span>{p.etat.grilleCompleteLe ? "🏆" : ""}</span>
              </summary>
              <div style={{ display: "grid", gridTemplateColumns: `repeat(${TAILLE}, minmax(0, 120px))`, gap: 4, marginTop: 12 }}>
                {DEFIS.map((d) => {
                  const le = p.etat.cochees[d.index];
                  return (
                    <div
                      key={d.index}
                      title={d.texte}
                      style={{
                        borderRadius: 6,
                        padding: "6px 4px",
                        fontSize: 11,
                        textAlign: "center",
                        lineHeight: 1.25,
                        border: `1px solid ${casesEnLigne.has(d.index) ? "#16A34A" : le ? "rgba(22,163,74,0.4)" : "var(--admin-border)"}`,
                        backgroundColor: le ? "rgba(74,222,128,0.15)" : "transparent",
                        opacity: le ? 1 : 0.55,
                      }}
                    >
                      <div>{d.emoji} {d.court}</div>
                      {le && <div style={{ color: "var(--admin-text-muted)", fontSize: 10, marginTop: 2 }}>{heure(le)}</div>}
                    </div>
                  );
                })}
              </div>
            </details>
          );
        })}
      </div>

      {/* ── Annonce ── */}
      <div style={{ marginTop: 32, backgroundColor: "var(--admin-card)", border: "1px solid var(--admin-border)", borderRadius: 12, padding: "14px 16px" }}>
        <p style={{ margin: "0 0 6px", fontWeight: 700, fontSize: 14 }}>📣 Annoncer le bingo aux clientes</p>
        <p style={{ margin: "0 0 10px", color: "var(--admin-text-muted)", fontSize: 13 }}>
          La notification sur le téléphone ne part pas toute seule : envoie-la depuis la page{" "}
          <Link href="/admin/notifications" style={{ color: "#B22222", fontWeight: 700 }}>Notifications</Link>{" "}
          le 1er décembre, avec par exemple :
        </p>
        <p style={{ margin: 0, fontSize: 13 }}><strong>Titre :</strong> 🎄 Le Bingo de décembre est lancé !</p>
        <p style={{ margin: "4px 0 0", fontSize: 13 }}><strong>Message :</strong> 25 défis à relever tout le mois. La première qui complète la grille gagne 1 mois offert ! Ouvre l&apos;app pour découvrir ta grille.</p>
      </div>
    </Cadre>
  );
}

function Cadre({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ maxWidth: 1100 }}>
      <h1 style={{ fontSize: 22, fontWeight: 800, margin: "0 0 6px" }}>🎄 Bingo de décembre</h1>
      {children}
    </div>
  );
}

import Link from "next/link";
import { ttlColors } from "@/lib/ttl-theme";
import { stadeInfo, symptomeInfo, prioriteInfo } from "@/lib/ttl-menopause";
import { lireBrouillon, TTL_DOULEURS, TTL_FREINS } from "@/lib/ttl-demarrage";

/** Son questionnaire de départ dans la page Profil : ses réponses, et de quoi les modifier. */
export default function TtlResumeDepart({ reponses }: { reponses: Record<string, unknown> | null }) {
  const r = lireBrouillon(reponses ?? {});
  const kg = (n: number) => `${String(n).replace(".", ",")} kg`;
  // Textes libres de l'ancien questionnaire du module 1, gardés tant qu'elle n'a pas refait le nouveau.
  const ancien = (cle: string) => (typeof reponses?.[cle] === "string" && (reponses[cle] as string).trim()) || null;

  const lignes: [string, string | null][] = [
    ["Âge", r.age != null ? `${r.age} ans` : null],
    ["Taille", r.taille != null ? `${r.taille} cm` : null],
    ["Poids au départ", r.poids_actuel != null ? kg(r.poids_actuel) : null],
    ["Poids où je me sentirais bien", r.poids_vise != null ? kg(r.poids_vise) : null],
    ["Où j'en suis", stadeInfo(r.stade)?.label ?? null],
    ["Ma priorité n°1", prioriteInfo(r.priorite) ? `${prioriteInfo(r.priorite)!.emoji} ${prioriteInfo(r.priorite)!.label}` : null],
    ["Dans 4 mois, je veux", r.objectif_texte ?? null],
    ["Sport au départ", r.frequence != null ? `${r.frequence} séance${r.frequence > 1 ? "s" : ""} par semaine` : null],
    ["À ménager", r.douleurs?.length ? r.douleurs.map((d) => TTL_DOULEURS.find((x) => x.value === d)?.label).join(", ") : null],
    ["Ce qui me freine", r.frein ? (r.frein === "autre" && r.frein_autre ? r.frein_autre : TTL_FREINS.find((f) => f.value === r.frein)?.label ?? null) : ancien("blocage")],
    ["Au départ", [r.energie && `énergie ${r.energie}/10`, r.sommeil && `sommeil ${r.sommeil}/10`, r.confiance && `confiance ${r.confiance}/10`].filter(Boolean).join(" · ") || null],
  ];

  return (
    <div style={{ background: ttlColors.card, border: `1px solid ${ttlColors.cardBorder}`, borderRadius: 16, padding: "14px 18px", marginTop: 12 }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <p className="font-body" style={{ margin: 0, color: ttlColors.text, fontSize: 14, fontWeight: 700 }}>📝 Mon questionnaire de départ</p>
        <Link href="/ttl?questionnaire=1&retour=profil" className="font-body" style={{ color: ttlColors.redBright, fontSize: 12.5, fontWeight: 700, textDecoration: "none", whiteSpace: "nowrap" }}>
          {lignes.some(([, v]) => v) ? "Modifier ›" : "Remplir ›"}
        </Link>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 12 }}>
        {lignes.filter(([, v]) => v).map(([titre, valeur]) => (
          <div key={titre}>
            <p className="font-body" style={{ margin: 0, color: ttlColors.muted, fontSize: 12 }}>{titre}</p>
            <p className="font-body" style={{ margin: "2px 0 0", color: ttlColors.text, fontSize: 14, fontWeight: 600, lineHeight: 1.4, whiteSpace: "pre-wrap" }}>{valeur}</p>
          </div>
        ))}
        {!!r.symptomes?.length && (
          <div>
            <p className="font-body" style={{ margin: "0 0 6px", color: ttlColors.muted, fontSize: 12 }}>Ce qui me pèse</p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {r.symptomes.map((s) => {
                const info = symptomeInfo(s);
                return info ? (
                  <span key={s} className="font-body" style={{ background: ttlColors.chip, border: `1px solid ${ttlColors.chipBorder}`, color: ttlColors.text, borderRadius: 20, padding: "4px 10px", fontSize: 12 }}>
                    {info.emoji} {info.label}
                  </span>
                ) : null;
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

import { ttlColors } from "@/lib/ttl-theme";

/**
 * En-tête de section de l'accueil TTL, le même partout : titre à gauche, puis
 * tout à droite le compteur et le bouton « Afficher ▾ / Masquer ▴ » (pastille ronde).
 * Sans `onBasculer`, pas de bouton (section qui ne se replie pas).
 */
export default function TtlEnTeteRepliable({ titre, compteur, ouvert, onBasculer, style }: {
  titre: React.ReactNode;
  compteur?: string;
  ouvert?: boolean;
  onBasculer?: () => void;
  style?: React.CSSProperties;
}) {
  return (
    <div
      className="font-body"
      style={{
        color: ttlColors.offWhite, fontSize: 15, letterSpacing: "1.5px", margin: "22px 0 12px", paddingLeft: 10,
        borderLeft: `3px solid ${ttlColors.redBright}`, display: "flex", alignItems: "center", gap: 10, fontWeight: 700, minHeight: 28,
        ...style,
      }}
    >
      <span style={{ minWidth: 0 }}>{titre}</span>
      <span style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
        {compteur && <span style={{ color: ttlColors.muted, fontSize: 11, letterSpacing: 0, fontWeight: 400 }}>{compteur}</span>}
        {onBasculer && (
          <button
            onClick={onBasculer}
            aria-expanded={ouvert}
            className="font-body"
            style={{ display: "flex", alignItems: "center", gap: 5, background: ttlColors.chip, border: `1px solid ${ttlColors.chipBorder}`, color: ttlColors.text, borderRadius: 20, padding: "4px 11px", fontSize: 11.5, fontWeight: 700, letterSpacing: 0, cursor: "pointer" }}
          >
            {ouvert ? "Masquer" : "Afficher"}
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" style={{ transform: ouvert ? "rotate(180deg)" : "none", transition: "transform 0.2s" }}>
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </button>
        )}
      </span>
    </div>
  );
}

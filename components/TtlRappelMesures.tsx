import Link from "next/link";
import { ttlColors } from "@/lib/ttl-theme";
import type { RappelMesures } from "@/lib/mesures-rappel";

/**
 * Carte en haut de l'accueil TTL, visible SEULEMENT quand il est temps de saisir
 * ses mesures (jamais fait, ou 14 jours passés). Elle reste affichée tant que la
 * cliente n'a pas saisi ses nouvelles mesures (règle de Mael). Le reste du temps, elle
 * disparaît : les mesures restent dans l'onglet « Mesures » de la barre du bas.
 */
export default function TtlRappelMesures({ rappel }: { rappel: RappelMesures }) {
  if (!rappel.du) return null;
  const premiere = rappel.joursDepuis == null;
  return (
    <Link href="/ttl/mesures" style={{ textDecoration: "none", display: "block", marginBottom: 22 }}>
      <div style={{ background: "rgba(178,34,34,0.1)", border: `1.5px solid ${ttlColors.red}`, borderRadius: 20, padding: "16px 18px", display: "flex", alignItems: "center", gap: 14 }}>
        <span style={{ fontSize: 30, lineHeight: 1 }}>📏</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="font-body" style={{ color: ttlColors.redBright, fontSize: 11, fontWeight: 800, letterSpacing: "0.06em", margin: "0 0 4px" }}>
            {premiere ? "TON POINT DE DÉPART" : "C'EST LE JOUR DE TES MESURES"}
          </p>
          <p className="font-body" style={{ color: ttlColors.text, fontSize: 15, fontWeight: 700, margin: 0, lineHeight: 1.3 }}>
            {premiere ? "Prends tes premières mesures" : "Mets à jour tes mesures"}
          </p>
          <p className="font-body" style={{ color: ttlColors.textSoft, fontSize: 12.5, margin: "4px 0 0", lineHeight: 1.4 }}>
            {premiere
              ? "Demain matin, à jeun : poids, tours et photos. 2 minutes, et tu verras tes courbes avancer."
              : `Dernière saisie il y a ${rappel.joursDepuis} jours. Prends-les le matin à jeun, ça prend 2 minutes.`}
          </p>
        </div>
        <span style={{ background: ttlColors.red, color: "#fff", borderRadius: 12, padding: "9px 12px", fontSize: 13, fontWeight: 800, whiteSpace: "nowrap" }} className="font-body">
          J&apos;y vais
        </span>
      </div>
    </Link>
  );
}

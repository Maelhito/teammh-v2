"use client";

import { useEffect, useState } from "react";
import type { TtlRecette } from "@/lib/ttl";

type Cote = "gauche" | "droite";

/** Côté de la photo, une fois trouvé pour une image : gardé pour toute la visite. */
const cotes = new Map<string, Cote>();

/**
 * Une fiche recette est une image coupée en deux : la photo du plat d'un côté,
 * le texte sur un fond sombre de l'autre. Selon les fiches, la photo est à
 * gauche ou à droite. On la repère en comparant les deux bords : le côté du
 * texte est le plus sombre et le plus terne.
 */
function detecter(url: string): Promise<Cote> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const L = 40, H = 28;
        const canvas = document.createElement("canvas");
        canvas.width = L;
        canvas.height = H;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) return reject(new Error("canvas"));
        ctx.drawImage(img, 0, 0, L, H);
        const { data } = ctx.getImageData(0, 0, L, H);
        const score = (x0: number, x1: number) => {
          let total = 0, n = 0;
          for (let y = 0; y < H; y++) {
            for (let x = x0; x < x1; x++) {
              const i = (y * L + x) * 4;
              const r = data[i], g = data[i + 1], b = data[i + 2];
              const max = Math.max(r, g, b), min = Math.min(r, g, b);
              // Luminosité + couleur : la photo du plat gagne sur les deux.
              total += (0.299 * r + 0.587 * g + 0.114 * b) + (max - min);
              n++;
            }
          }
          return total / n;
        };
        resolve(score(0, 14) >= score(26, 40) ? "gauche" : "droite");
      } catch (e) {
        reject(e);
      }
    };
    img.onerror = () => reject(new Error("image"));
    img.src = url;
  });
}

/** Vignette recadrée sur la photo du plat (bulles et vignettes de « Ma semaine »). */
export default function PhotoPlat({ recette, zoom = 260, style }: { recette: TtlRecette; zoom?: number; style?: React.CSSProperties }) {
  const url = recette.miniature_url ?? recette.photo_url;
  const [cote, setCote] = useState<Cote | null>(() => cotes.get(url) ?? null);

  useEffect(() => {
    const connu = cotes.get(url);
    if (connu) { setCote(connu); return; }
    let annule = false;
    detecter(url)
      .then((c) => { cotes.set(url, c); if (!annule) setCote(c); })
      .catch(() => { if (!annule) setCote("gauche"); });
    return () => { annule = true; };
  }, [url]);

  return (
    <span
      role="img"
      aria-label={recette.titre}
      style={{
        display: "block",
        flexShrink: 0,
        backgroundColor: "rgba(0,0,0,0.08)",
        backgroundImage: cote ? `url("${url}")` : undefined,
        backgroundSize: `${zoom}% auto`,
        backgroundPosition: cote === "droite" ? "82% 62%" : "18% 62%",
        backgroundRepeat: "no-repeat",
        ...style,
      }}
    />
  );
}

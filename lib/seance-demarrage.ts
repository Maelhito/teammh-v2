import { nomItem, type DecodedProgramme, type ItemGrille } from "@/lib/programme-planning";

export interface SeanceAValider {
  assignmentId: string;
  gridKey: string;
  nom: string;
  /** Date ISO du démarrage */
  demarreeLe: string;
}

/** Une séance démarrée il y a plus longtemps n'est plus proposée à la validation. */
const DELAI_JOURS = 7;
/** Le temps de faire la séance : avant, elle est sans doute encore en cours. */
const DELAI_MINUTES = 20;

/**
 * Séances démarrées mais jamais validées, récentes : l'app propose à la cliente
 * de les valider (elle a pu fermer l'app avant d'appuyer sur « Terminer »).
 */
export function seancesAValider(programmes: DecodedProgramme[], maintenant: Date = new Date()): SeanceAValider[] {
  const t = maintenant.getTime();
  return programmes
    .flatMap((p) =>
      Object.entries(p.seancesCommencees)
        .filter(([gridKey, iso]) => {
          if (p.seancesTerminees.includes(gridKey)) return false;
          if (!(p.grid[gridKey] ?? []).length) return false; // séance déplacée ou retirée
          const ecart = t - new Date(iso).getTime();
          return ecart >= DELAI_MINUTES * 60_000 && ecart <= DELAI_JOURS * 86_400_000;
        })
        .map(([gridKey, iso]) => ({
          assignmentId: p.id,
          gridKey,
          nom: ((p.grid[gridKey] ?? []) as ItemGrille[]).map(nomItem).filter(Boolean).join(" + ") || "Ta séance",
          demarreeLe: iso,
        }))
    )
    .sort((a, b) => a.demarreeLe.localeCompare(b.demarreeLe));
}

/**
 * Prévient le serveur que la cliente démarre une séance (voir
 * `/api/entrainement/commencer`). Sans attendre la réponse et sans jamais
 * bloquer la séance : si l'appel échoue, la cliente s'entraîne quand même.
 */
export function signalerDemarrage(assignmentId: string, gridKey: string): void {
  fetch("/api/entrainement/commencer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ assignmentId, gridKey }),
    keepalive: true,
  }).catch(() => {});
}

/**
 * Simulation d'identité en local — jamais active en production.
 *
 * En développement, l'appli n'a pas de session : `checkCoachAccess` renvoie un
 * utilisateur factice qui porte l'e-mail admin. Résultat, `npm run dev` montre
 * toujours l'écran le plus permissif qui soit, l'exact contraire de ce qu'on
 * veut quand on cherche à voir ce qu'un coach, lui, a le droit de faire.
 *
 * Deux lignes dans `.env.local` suffisent à se mettre à sa place :
 *
 *   DEV_COACH_ONLY=1
 *   DEV_TEAM_MEMBER_IDS=<id team_members du coach>   # plusieurs séparés par ,
 *
 * `.env.local` n'est pas versionné et ces variables n'existent pas sur Vercel :
 * la simulation reste sur la machine de celui qui la règle.
 */
export interface SimulationCoach {
  actif: boolean;
  teamMemberIds: string[];
}

export function simulationCoach(): SimulationCoach {
  if (process.env.NODE_ENV !== "development") return { actif: false, teamMemberIds: [] };
  const teamMemberIds = (process.env.DEV_TEAM_MEMBER_IDS ?? "")
    .split(",")
    .map(s => s.trim())
    .filter(Boolean);
  return {
    actif: process.env.DEV_COACH_ONLY === "1" || teamMemberIds.length > 0,
    teamMemberIds,
  };
}

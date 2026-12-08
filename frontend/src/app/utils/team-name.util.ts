export const TEAM_NAME_TAKEN = 'Une équipe porte déjà ce nom.';

/**
 * Same comparison as the server: neither the case nor the surrounding spaces tell two names apart.
 * A blank name is never taken: the server chooses one.
 */
export function isTeamNameTaken(name: string, usedNames: string[]): boolean {
  const key = name.trim().toLowerCase();
  return !!key && usedNames.some((used) => used.trim().toLowerCase() === key);
}

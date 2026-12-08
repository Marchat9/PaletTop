const AUTO_TEAM_NAME = /^Équipe (\d+)$/i;

/** Unique index on the team name within its tournament, on `lower(trim(name))`. */
export const TEAM_NAME_UNIQUE_INDEX = 'UQ_team_tournament_name';

/** Two names are the same team name when their keys are equal. */
function teamNameKey(name: string): string {
    return name.trim().toLowerCase();
}

/** The first of `names` already in `used`, or repeated within `names`. */
export function findTakenName(names: string[], used: string[]): string | undefined {
    const keys = new Set(used.map(teamNameKey));
    return names.find((name) => {
        const key = teamNameKey(name);
        if (keys.has(key)) return true;
        keys.add(key);
        return false;
    });
}

/** Number for the next automatic team name: after the highest one in use, never reused. */
export function nextTeamNumber(names: string[]): number {
    return (
        names.reduce((highest, name) => {
            const match = AUTO_TEAM_NAME.exec(name.trim());
            return match ? Math.max(highest, Number(match[1])) : highest;
        }, 0) + 1
    );
}

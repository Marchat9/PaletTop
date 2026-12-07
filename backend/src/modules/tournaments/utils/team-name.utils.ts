const AUTO_TEAM_NAME = /^Équipe (\d+)$/;

/** Number for the next automatic team name: after the highest one in use, never reused. */
export function nextTeamNumber(names: string[]): number {
    return (
        names.reduce((highest, name) => {
            const match = AUTO_TEAM_NAME.exec(name.trim());
            return match ? Math.max(highest, Number(match[1])) : highest;
        }, 0) + 1
    );
}

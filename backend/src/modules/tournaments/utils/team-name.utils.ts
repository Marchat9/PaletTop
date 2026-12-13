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

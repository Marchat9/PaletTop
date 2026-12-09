/** The number of the next team: after the highest in use, so a number is never given twice. */
export function nextTeamNumber(usedNumbers: number[]): number {
    return Math.max(0, ...usedNumbers) + 1;
}

/** A rank in French: `1er`, `2e`, `3e`… */
export function ordinal(rank: number): string {
  return rank === 1 ? '1er' : `${rank}e`;
}

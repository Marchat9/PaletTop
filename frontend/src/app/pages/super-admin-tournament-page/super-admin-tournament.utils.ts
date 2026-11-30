const MILLISECONDS_PER_MINUTE = 60_000;

/**
 * Duration of a match in whole minutes; null while it has not both started and finished,
 * or when its end precedes its start.
 */
export function matchDurationMinutes(
  startedAt: string | null,
  finishedAt: string | null,
): number | null {
  if (!startedAt || !finishedAt) {
    return null;
  }
  const elapsed = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  return Number.isFinite(elapsed) && elapsed >= 0
    ? Math.round(elapsed / MILLISECONDS_PER_MINUTE)
    : null;
}

/** Lower case without accents, so that « eloise » finds « Éloïse ». */
export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

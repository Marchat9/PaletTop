/** Lower case without accents nor surrounding spaces, so that « eloise » finds « Éloïse ». */
export function normalizeSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

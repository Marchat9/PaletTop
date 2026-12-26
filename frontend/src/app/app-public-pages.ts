/**
 * Pages open to everyone, written as HTML at build time for the search engines. Each one has its
 * own heading. To add one, also list it in nginx.conf and in the startup script of
 * docker-entrypoint.d.
 */
export const PUBLIC_PAGES: readonly string[] = [
  'accueil',
  'friendly-match',
  'regles-palet-breton',
  'regles-palet-vendeen',
  'organiser-concours-palet',
];

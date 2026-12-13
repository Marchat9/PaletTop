import { RenderMode, ServerRoute } from '@angular/ssr';

/**
 * Only the home page is written as HTML at build time, for the crawlers. Every other page depends
 * on a code, a password or the storage of the browser: it is rendered there.
 */
export const serverRoutes: ServerRoute[] = [
  { path: 'accueil', renderMode: RenderMode.Prerender },
  { path: '**', renderMode: RenderMode.Client },
];

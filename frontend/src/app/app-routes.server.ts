import { RenderMode, ServerRoute } from '@angular/ssr';
import { PUBLIC_PAGES } from './app-public-pages';

/**
 * Only the public pages are written as HTML at build time, for the crawlers. Every other page
 * depends on a code, a password or the storage of the browser: it is rendered there.
 */
export const serverRoutes: ServerRoute[] = [
  ...PUBLIC_PAGES.map((path): ServerRoute => ({ path, renderMode: RenderMode.Prerender })),
  { path: '**', renderMode: RenderMode.Client },
];

import { ApplicationConfig, mergeApplicationConfig, signal } from '@angular/core';
import { provideServerRendering, withRoutes } from '@angular/ssr';
import { serverRoutes } from './app-routes.server';
import { appConfig } from './app.config';
import { IconFontService } from './shared/icon/icon-font.service';

/** Build-time rendering only: no Node server runs in production, nginx serves the files. */
export const serverConfig: ApplicationConfig = mergeApplicationConfig(appConfig, {
  providers: [
    provideServerRendering(withRoutes(serverRoutes)),
    // No icon font at build time, and no fallback glyph: it would show up in search snippets.
    { provide: IconFontService, useValue: { loaded: signal(false), fallbackEnabled: false } },
  ],
});

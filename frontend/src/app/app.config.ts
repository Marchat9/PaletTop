import {
  ApplicationConfig,
  LOCALE_ID,
  mergeApplicationConfig,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideClientHydration } from '@angular/platform-browser';
import { provideRouter, TitleStrategy } from '@angular/router';
import { provideEffects } from '@ngrx/effects';
import { provideStore } from '@ngrx/store';
import { provideStoreDevtools } from '@ngrx/store-devtools';
import { provideAnimations } from '@angular/platform-browser/animations';
import { provideToastr } from 'ngx-toastr';
import { provideServiceWorker } from '@angular/service-worker';

import { environment } from '../environments/environment';
import { routes } from './app-routes';
import { AppTitleStrategy } from './app-title-strategy';
import { effects, reducers } from './store/app-store';

/** Shared by the browser and the build-time prerendering: only what is needed to draw a page. */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: TitleStrategy, useClass: AppTitleStrategy },
    // Keeps the prerendered home on screen instead of rebuilding it.
    provideClientHydration(),
    provideStore(reducers),
    provideAnimations(),
    provideToastr({
      progressBar: true,
      progressAnimation: 'decreasing',
      positionClass: 'toast-top-right-custom',
    }),
    { provide: LOCALE_ID, useValue: 'fr-FR' },
    ...(!environment.production
      ? [
          provideStoreDevtools({
            maxAge: 25,
            logOnly: false,
            autoPause: true,
          }),
        ]
      : []),
  ],
};

/**
 * Effects are where the app reaches the backend, the storage and the browser APIs. They are left
 * out of the prerendering, so an action dispatched there has no side effect and needs no check.
 */
export const browserConfig: ApplicationConfig = mergeApplicationConfig(appConfig, {
  providers: [
    provideEffects(effects),
    provideServiceWorker('ngsw-worker.js', {
      enabled: environment.pwa.enabled,
      registrationStrategy: 'registerWhenStable:30000',
    }),
  ],
});

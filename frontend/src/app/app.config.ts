import { ApplicationConfig, provideBrowserGlobalErrorListeners, LOCALE_ID } from '@angular/core';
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

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    { provide: TitleStrategy, useClass: AppTitleStrategy },
    // Keeps the prerendered home on screen instead of rebuilding it.
    provideClientHydration(),
    provideStore(reducers),
    provideEffects(effects),
    provideAnimations(),
    provideToastr({
      progressBar: true,
      progressAnimation: 'decreasing',
      positionClass: 'toast-top-right-custom',
    }),
    { provide: LOCALE_ID, useValue: 'fr-FR' },
    provideServiceWorker('ngsw-worker.js', {
      enabled: environment.pwa.enabled,
      registrationStrategy: 'registerWhenStable:30000',
    }),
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

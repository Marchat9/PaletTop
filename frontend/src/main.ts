import { registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { bootstrapApplication } from '@angular/platform-browser';
import { browserConfig } from './app/app.config';
import { App } from './app/app';

registerLocaleData(localeFr);

bootstrapApplication(App, browserConfig).catch((err) => console.error(err));

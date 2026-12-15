import { inject, Injectable } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

export const HOME_TITLE = 'Tournoi de palet gratuit en ligne et suivi club | PaletTop';
export const DEFAULT_TITLE = 'PaletTop';

/** A route without title gets the app name rather than keeping the one of the previous page. */
@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.title.setTitle(this.buildTitle(snapshot) ?? DEFAULT_TITLE);
  }
}

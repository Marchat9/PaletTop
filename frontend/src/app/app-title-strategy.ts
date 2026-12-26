import { inject, Injectable } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { ActivatedRouteSnapshot, RouterStateSnapshot, TitleStrategy } from '@angular/router';

export const HOME_TITLE = 'Tournoi de palet gratuit en ligne et suivi club | PaletTop';
export const DEFAULT_TITLE = 'PaletTop';
/** Same text as the description of index.html. */
export const DEFAULT_DESCRIPTION =
  'Organisez gratuitement un concours de palet : poules, tableaux, scores et classement en direct. Suivi des entraînements de club.';

/**
 * A route without title or description gets the ones of the app rather than keeping those of the
 * previous page. The description of a route is read from its `data`.
 */
@Injectable({ providedIn: 'root' })
export class AppTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);

  private readonly meta = inject(Meta);

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.title.setTitle(this.buildTitle(snapshot) ?? DEFAULT_TITLE);

    let route: ActivatedRouteSnapshot | null | undefined = snapshot.root;
    while (route?.firstChild) {
      route = route.firstChild;
    }
    const description: string = route?.data?.['description'] ?? DEFAULT_DESCRIPTION;
    this.meta.updateTag({ name: 'description', content: description });
  }
}

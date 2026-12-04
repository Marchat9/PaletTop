import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Store } from '@ngrx/store';
import { map, take } from 'rxjs';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';

/**
 * No super-admin password, no super-admin sub-page: back to the home page (`/super-admin` itself
 * sends there without a password). Every super-admin endpoint asks for the password, so a page
 * opened without it would have nothing to show.
 */
export const superAdminConnectedGuard: CanActivateFn = () => {
  const router = inject(Router);

  return inject(Store)
    .select(selectSuperAdminPassword)
    .pipe(
      take(1),
      map((password) => (password ? true : router.createUrlTree(['/']))),
    );
};

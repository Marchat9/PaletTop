import { Router } from '@angular/router';

const SUPER_ADMIN_ROOT = '/super-admin';

/**
 * Whether the navigation in progress stays inside the super-admin area (list and detail
 * pages), so that a page being left there keeps the super-admin password.
 */
export function isNavigatingWithinSuperAdmin(router: Router): boolean {
  const navigation = router.currentNavigation();
  const target = navigation?.finalUrl ?? navigation?.extractedUrl;
  if (!target) return false;

  const path = router.serializeUrl(target).split(/[?#]/)[0];
  return path === SUPER_ADMIN_ROOT || path.startsWith(`${SUPER_ADMIN_ROOT}/`);
}

import { DefaultUrlSerializer, Navigation, Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { isNavigatingWithinSuperAdmin } from './super-admin-session.util';

const serializer = new DefaultUrlSerializer();

function routerNavigatingTo(url: string | null): Router {
  const navigation =
    url === null
      ? null
      : ({ finalUrl: serializer.parse(url), extractedUrl: serializer.parse(url) } as Navigation);
  return {
    currentNavigation: () => navigation,
    serializeUrl: (tree) => serializer.serialize(tree),
  } as Pick<Router, 'currentNavigation' | 'serializeUrl'> as Router;
}

describe('isNavigatingWithinSuperAdmin', () => {
  it('is true when the navigation goes to a super-admin detail page', () => {
    expect(isNavigatingWithinSuperAdmin(routerNavigatingTo('/super-admin/tournament/t1'))).toBe(
      true,
    );
  });

  it('is true when the navigation goes back to the super-admin list', () => {
    expect(isNavigatingWithinSuperAdmin(routerNavigatingTo('/super-admin?tab=x'))).toBe(true);
  });

  it('is false when the navigation leaves the super-admin area', () => {
    expect(isNavigatingWithinSuperAdmin(routerNavigatingTo('/accueil'))).toBe(false);
  });

  it('is false for a route that only shares the prefix', () => {
    expect(isNavigatingWithinSuperAdmin(routerNavigatingTo('/super-administration'))).toBe(false);
  });

  it('is false without a navigation in progress', () => {
    expect(isNavigatingWithinSuperAdmin(routerNavigatingTo(null))).toBe(false);
  });
});

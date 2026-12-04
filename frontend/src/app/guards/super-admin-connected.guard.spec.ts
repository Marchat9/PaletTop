import { TestBed } from '@angular/core/testing';
import {
  ActivatedRouteSnapshot,
  GuardResult,
  provideRouter,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { firstValueFrom, Observable } from 'rxjs';
import { beforeEach, describe, expect, it } from 'vitest';
import { selectSuperAdminPassword } from 'src/app/store/superadmin/superadmin.selectors';
import { superAdminConnectedGuard } from './super-admin-connected.guard';

// The guard always answers with an observable: it reads the store.
function run(): Promise<GuardResult> {
  return firstValueFrom(
    TestBed.runInInjectionContext(() =>
      superAdminConnectedGuard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    ) as Observable<GuardResult>,
  );
}

describe('superAdminConnectedGuard', () => {
  let store: MockStore;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideMockStore({ selectors: [{ selector: selectSuperAdminPassword, value: null }] }),
      ],
    });
    store = TestBed.inject(MockStore);
  });

  it('redirects to the home page without password', async () => {
    const result = await run();

    expect(result).toEqual(TestBed.inject(Router).createUrlTree(['/']));
  });

  it('redirects to the home page with an empty password', async () => {
    store.overrideSelector(selectSuperAdminPassword, '');
    store.refreshState();

    const result = await run();

    expect(result).toEqual(TestBed.inject(Router).createUrlTree(['/']));
  });

  it('allows with password', async () => {
    store.overrideSelector(selectSuperAdminPassword, 'secret');
    store.refreshState();

    await expect(run()).resolves.toBe(true);
  });
});

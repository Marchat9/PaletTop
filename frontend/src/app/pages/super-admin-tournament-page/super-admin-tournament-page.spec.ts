import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import {
  ActivatedRoute,
  convertToParamMap,
  Navigation,
  ParamMap,
  provideRouter,
  Router,
} from '@angular/router';
import { Action } from '@ngrx/store';
import { provideMockActions } from '@ngrx/effects/testing';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { BehaviorSubject, of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import {
  clearSuperAdminTournamentDetail,
  loadSuperAdminTournamentTab,
} from 'src/app/store/superadmin-tournament-detail/superadmin-tournament-detail.actions';
import {
  selectSuperAdminTournamentConfiguration,
  selectSuperAdminTournamentOverview,
  selectSuperAdminTournamentRanking,
  selectSuperAdminTournamentRounds,
  selectSuperAdminTournamentTeams,
} from 'src/app/store/superadmin-tournament-detail/superadmin-tournament-detail.selectors';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { SuperAdminTournamentOverviewDto } from 'src/app/services/super-admin-tournament.service';
import {
  deleteSuperAdminTournaments,
  deleteSuperAdminTournamentsFailure,
  deleteSuperAdminTournamentsSuccess,
} from 'src/app/store/superadmin-tournaments/superadmin-tournaments.actions';
import { clearSuperAdminSession } from 'src/app/store/superadmin/superadmin.actions';
import { SuperAdminTournamentPageComponent } from './super-admin-tournament-page';

const EMPTY_BLOCK = { data: null, isLoading: false, error: null };

/** Query params of the page under test. */
interface PageQueryParams {
  tab?: string;
}

/** Just what the header needs of a draft tournament. */
const DRAFT_TOURNAMENT = {
  id: 't1',
  code: 'ABC123',
  name: 'Tournoi du dimanche',
  date: new Date('2026-11-30'),
  status: TournamentStatus.DRAFT,
  teams: [],
  configuration: { competitionMode: 'standard' },
  progress: { totalMatches: 0 },
} as unknown as SuperAdminTournamentOverviewDto;

function setup(queryParams: PageQueryParams = {}) {
  const actions$ = new Subject<Action>();
  const dialog = { open: vi.fn(() => ({ closed: of(true) })) };
  const paramMap = new BehaviorSubject<ParamMap>(convertToParamMap({ id: 't1' }));
  const queryParamMap = new BehaviorSubject<ParamMap>(convertToParamMap(queryParams));
  const activatedRoute = { paramMap, queryParamMap } as unknown as ActivatedRoute;

  TestBed.configureTestingModule({
    imports: [SuperAdminTournamentPageComponent],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: activatedRoute },
      { provide: Dialog, useValue: dialog },
      provideMockActions(() => actions$),
      provideMockStore({
        selectors: [
          selectSuperAdminTournamentOverview,
          selectSuperAdminTournamentTeams,
          selectSuperAdminTournamentRounds,
          selectSuperAdminTournamentRanking,
          selectSuperAdminTournamentConfiguration,
        ].map((selector) => ({ selector, value: EMPTY_BLOCK })),
      }),
    ],
  });

  const store = TestBed.inject(MockStore);
  const dispatchSpy = vi.spyOn(store, 'dispatch');
  const fixture = TestBed.createComponent(SuperAdminTournamentPageComponent);
  fixture.detectChanges();
  const router = TestBed.inject(Router);
  return {
    fixture,
    component: fixture.componentInstance,
    store,
    dispatchSpy,
    actions$,
    dialog,
    paramMap,
    queryParamMap,
    router,
  };
}

/** Destroys the page while a navigation towards the given url is in progress. */
function destroyWhileNavigatingTo(
  { fixture, router }: { fixture: { destroy: () => void }; router: Router },
  url: string,
): void {
  const tree = router.parseUrl(url);
  vi.spyOn(router, 'currentNavigation').mockReturnValue({
    finalUrl: tree,
    extractedUrl: tree,
  } as Navigation);
  fixture.destroy();
}

describe('SuperAdminTournamentPageComponent', () => {
  it('defaults to the overview tab', () => {
    const { component } = setup();

    expect(component.activeTab()).toBe('overview');
  });

  it('reads the tab from the query param', () => {
    const { component } = setup({ tab: 'ranking' });

    expect(component.activeTab()).toBe('ranking');
  });

  it('falls back to the overview tab on an unknown query param', () => {
    const { component } = setup({ tab: 'nope' });

    expect(component.activeTab()).toBe('overview');
  });

  it('dispatches loadSuperAdminTournamentTab for the active tab with the route id', () => {
    const { dispatchSpy, queryParamMap } = setup({ tab: 'teams' });

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTournamentTab({ id: 't1', tab: 'teams', force: false }),
    );

    queryParamMap.next(convertToParamMap({ tab: 'configuration' }));

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTournamentTab({ id: 't1', tab: 'configuration', force: false }),
    );
  });

  // The header (name, status, code…) comes from the overview, whatever tab is open.
  it('loads the overview for the header when another tab is open', () => {
    const { dispatchSpy } = setup({ tab: 'teams' });

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: false }),
    );
  });

  it('refresh forces the reload of the active tab', () => {
    const { component, dispatchSpy } = setup({ tab: 'rounds' });

    component.refresh();

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadSuperAdminTournamentTab({ id: 't1', tab: 'rounds', force: true }),
    );
  });

  // The header (status, team count) must not stay stale after a refresh from another tab.
  it('refresh also forces the reload of the overview when another tab is open', () => {
    const { component, dispatchSpy } = setup({ tab: 'rounds' });
    dispatchSpy.mockClear();

    component.refresh();

    expect(dispatchSpy.mock.calls.map(([action]) => action)).toEqual([
      loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: true }),
      loadSuperAdminTournamentTab({ id: 't1', tab: 'rounds', force: true }),
    ]);
  });

  it('refresh reloads the overview only once when it is the active tab', () => {
    const { component, dispatchSpy } = setup();
    dispatchSpy.mockClear();

    component.refresh();

    expect(dispatchSpy.mock.calls.map(([action]) => action)).toEqual([
      loadSuperAdminTournamentTab({ id: 't1', tab: 'overview', force: true }),
    ]);
  });

  it('dispatches clear on destroy', () => {
    const { fixture, dispatchSpy } = setup();

    fixture.destroy();

    expect(dispatchSpy).toHaveBeenCalledWith(clearSuperAdminTournamentDetail());
  });

  it('clears the super-admin password when leaving the super-admin area', () => {
    const page = setup();

    destroyWhileNavigatingTo(page, '/accueil');

    expect(page.dispatchSpy).toHaveBeenCalledWith(clearSuperAdminSession());
    expect(page.dispatchSpy).toHaveBeenCalledWith(clearSuperAdminTournamentDetail());
  });

  it('keeps the super-admin password when navigating back to the super-admin list', () => {
    const page = setup();

    destroyWhileNavigatingTo(page, '/super-admin');

    expect(page.dispatchSpy).not.toHaveBeenCalledWith(clearSuperAdminSession());
    expect(page.dispatchSpy).toHaveBeenCalledWith(clearSuperAdminTournamentDetail());
  });

  it('dispatches clear when the route id changes, before loading the new tournament', () => {
    const { dispatchSpy, paramMap } = setup();
    dispatchSpy.mockClear();

    paramMap.next(convertToParamMap({ id: 't2' }));

    expect(dispatchSpy.mock.calls.map(([action]) => action)).toEqual([
      clearSuperAdminTournamentDetail(),
      loadSuperAdminTournamentTab({ id: 't2', tab: 'overview', force: false }),
    ]);
  });

  describe('deleting a tournament that is not active', () => {
    // The teams tab keeps the overview tab (and its many inputs) out of the DOM.
    function setupWithDraftTournament() {
      const page = setup({ tab: 'teams' });
      page.store.overrideSelector(selectSuperAdminTournamentOverview, {
        ...EMPTY_BLOCK,
        data: DRAFT_TOURNAMENT,
      });
      page.store.refreshState();
      const navigateSpy = vi.spyOn(page.router, 'navigate').mockResolvedValue(true);
      return { ...page, navigateSpy };
    }

    it('waits for the deletion to succeed before going back to the list', () => {
      const { component, dispatchSpy, actions$, navigateSpy } = setupWithDraftTournament();

      component.onDeleteRequested();

      expect(dispatchSpy).toHaveBeenCalledWith(deleteSuperAdminTournaments({ ids: ['t1'] }));
      expect(navigateSpy).not.toHaveBeenCalled();

      actions$.next(deleteSuperAdminTournamentsSuccess({ ids: ['t1'] }));

      expect(navigateSpy).toHaveBeenCalledWith(['/super-admin']);
    });

    it('stays on the page when the deletion fails', () => {
      const { component, actions$, navigateSpy } = setupWithDraftTournament();

      component.onDeleteRequested();
      actions$.next(
        deleteSuperAdminTournamentsFailure({ ids: ['t1'], error: 'Mot de passe invalide' }),
      );
      actions$.next(deleteSuperAdminTournamentsSuccess({ ids: ['t1'] }));

      expect(navigateSpy).not.toHaveBeenCalled();
    });

    // Another deletion (e.g. from a second tab's list) must not decide for this page.
    it("ignores the outcome of another tournament's deletion", () => {
      const { component, actions$, navigateSpy } = setupWithDraftTournament();

      component.onDeleteRequested();
      actions$.next(deleteSuperAdminTournamentsFailure({ ids: ['t2'], error: 'Erreur' }));
      actions$.next(deleteSuperAdminTournamentsSuccess({ ids: ['t1'] }));

      expect(navigateSpy).toHaveBeenCalledWith(['/super-admin']);
    });

    it("does not leave the page on another tournament's successful deletion", () => {
      const { component, actions$, navigateSpy } = setupWithDraftTournament();

      component.onDeleteRequested();
      actions$.next(deleteSuperAdminTournamentsSuccess({ ids: ['t2'] }));

      expect(navigateSpy).not.toHaveBeenCalled();
    });
  });
});

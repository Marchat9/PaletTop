import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { BehaviorSubject, of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { connectTrainingAdministrator } from 'src/app/store/training/training.admin.actions';
import { loadMemberStats } from 'src/app/store/training/training.stats.actions';
import { AdminTrainingDto, TrainingMemberStatsDto } from 'src/app/store/training/training.models';
import {
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingData,
  selectCurrentTrainingIsLoading,
  selectMemberStats,
  selectMemberStatsError,
  selectMemberStatsErrorStatus,
  selectMemberStatsLoading,
} from 'src/app/store/training/training.selectors';
import { AdminTrainingStatsPage } from './admin-training-stats-page';

const training: AdminTrainingDto = {
  id: 'T1',
  code: 'ABCD',
  name: 'Palet Club',
  createdAt: '2026-09-01T10:00:00.000Z',
  members: [
    { id: 'M1', name: 'Lucie', code: 'L1' },
    { id: 'M2', name: 'Marc', code: 'M2' },
  ],
  adminMemberId: null,
};

const stats: TrainingMemberStatsDto = {
  memberId: 'M1',
  name: 'Lucie',
  season: null,
  seasons: [],
  clubRank: 1,
  clubSize: 2,
  clubTarget: null,
  badges: [],
  sessionsPlayed: 0,
  sessionsTotal: 0,
  played: 0,
  wins: 0,
  losses: 0,
  points: 0,
  pointsAgainst: 0,
  goalAverage: 0,
  bestStreak: 0,
  currentStreak: 0,
  form: [],
  partners: [],
  opponents: [],
  history: [],
};

/** Query string of the page URL: the period picked, if any. */
interface StatsPageQuery {
  seasonId?: string;
}

function setup(query: StatsPageQuery = {}) {
  // The query string changes in place: the router reuses the page for another period.
  const queryParamMap = new BehaviorSubject(convertToParamMap(query));
  const activatedRoute = {
    paramMap: of(convertToParamMap({ trainingCode: 'abcd', memberId: 'M1' })),
    queryParamMap,
  } as unknown as ActivatedRoute;
  const routerMock = { navigate: vi.fn() };

  TestBed.configureTestingModule({
    imports: [AdminTrainingStatsPage],
    providers: [
      { provide: ActivatedRoute, useValue: activatedRoute },
      { provide: Router, useValue: routerMock },
      provideMockStore({
        selectors: [
          { selector: selectCurrentTrainingData, value: null },
          {
            selector: selectCurrentTrainingAdminInformations,
            value: { code: 'ABCD', password: 'secret' },
          },
          { selector: selectCurrentTrainingIsLoading, value: true },
          { selector: selectMemberStats, value: null },
          { selector: selectMemberStatsLoading, value: false },
          { selector: selectMemberStatsError, value: null },
          { selector: selectMemberStatsErrorStatus, value: null },
        ],
      }),
    ],
  });

  const fixture = TestBed.createComponent(AdminTrainingStatsPage);
  const store = TestBed.inject(MockStore);
  const dispatchSpy = vi.spyOn(store, 'dispatch');
  return { fixture, store, routerMock, dispatchSpy, queryParamMap };
}

function connected(query: StatsPageQuery = {}) {
  const context = setup(query);
  context.store.overrideSelector(selectCurrentTrainingData, training);
  context.store.overrideSelector(selectCurrentTrainingIsLoading, false);
  context.store.refreshState();
  context.fixture.detectChanges();
  return context;
}

describe('AdminTrainingStatsPage', () => {
  it('connects as training administrator on a direct load of the page', () => {
    const { fixture, dispatchSpy } = setup();

    fixture.detectChanges();

    expect(dispatchSpy).toHaveBeenCalledWith(
      connectTrainingAdministrator({ code: 'ABCD', password: 'secret' }),
    );
    expect(dispatchSpy).not.toHaveBeenCalledWith(loadMemberStats({ memberId: 'M1' }));
  });

  it('loads the statistics of the member of the route once connected', () => {
    const { dispatchSpy } = connected();

    expect(dispatchSpy).toHaveBeenCalledWith(loadMemberStats({ memberId: 'M1' }));
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
  });

  it('changing the member navigates to its stats', () => {
    const { fixture, routerMock } = connected();

    fixture.componentInstance.changeMember('M2');

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/ABCD/stats/M2']);
  });

  it('changing the member keeps the period shown in the URL', () => {
    const { fixture, store, routerMock } = connected({ seasonId: 'all' });
    store.overrideSelector(selectMemberStats, { ...stats, season: null });
    store.refreshState();

    fixture.componentInstance.changeMember('M2');

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/ABCD/stats/M2'], {
      queryParams: { seasonId: 'all' },
    });
  });

  it('loads the period of the URL, the one chosen on the club ranking', () => {
    const { dispatchSpy } = connected({ seasonId: 'all' });

    expect(dispatchSpy).toHaveBeenCalledWith(loadMemberStats({ memberId: 'M1', seasonId: 'all' }));
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
  });

  it('changing the period puts it in the URL, then reloads with it', () => {
    const { fixture, dispatchSpy, routerMock, queryParamMap } = connected();
    dispatchSpy.mockClear();

    fixture.componentInstance.changePeriod('2025-09-01');

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/ABCD/stats/M1'], {
      queryParams: { seasonId: '2025-09-01' },
      replaceUrl: true,
    });
    queryParamMap.next(convertToParamMap({ seasonId: '2025-09-01' }));
    fixture.detectChanges();

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadMemberStats({ memberId: 'M1', seasonId: '2025-09-01' }),
    );
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
  });

  it('an unknown period of a URL loaded directly is dropped once the server refuses it', () => {
    const { fixture, store, routerMock } = setup({ seasonId: '1999-09-01' });
    // Not connected yet: the request waits for the group.
    fixture.detectChanges();
    store.overrideSelector(selectCurrentTrainingData, training);
    store.overrideSelector(selectCurrentTrainingIsLoading, false);
    store.refreshState();
    fixture.detectChanges();

    store.overrideSelector(selectMemberStatsError, 'Saison introuvable.');
    store.overrideSelector(selectMemberStatsErrorStatus, 400);
    store.refreshState();
    fixture.detectChanges();

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/ABCD/stats/M1'], {
      replaceUrl: true,
    });
  });

  it('an unknown period of the URL is dropped: the default one loads instead', () => {
    const { fixture, store, dispatchSpy, routerMock, queryParamMap } = connected({
      seasonId: '1999-09-01',
    });
    expect(dispatchSpy).toHaveBeenCalledWith(
      loadMemberStats({ memberId: 'M1', seasonId: '1999-09-01' }),
    );

    store.overrideSelector(selectMemberStatsError, 'Saison introuvable.');
    store.overrideSelector(selectMemberStatsErrorStatus, 400);
    store.refreshState();
    fixture.detectChanges();

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/ABCD/stats/M1'], {
      replaceUrl: true,
    });
    dispatchSpy.mockClear();
    queryParamMap.next(convertToParamMap({}));
    fixture.detectChanges();

    expect(dispatchSpy).toHaveBeenCalledWith(loadMemberStats({ memberId: 'M1' }));
  });

  it('keeps the period of the URL when its request fails for another reason', () => {
    for (const status of [0, 503]) {
      TestBed.resetTestingModule();
      const { fixture, store, routerMock } = connected({ seasonId: '2025-09-01' });

      store.overrideSelector(selectMemberStatsError, 'Erreur serveur');
      store.overrideSelector(selectMemberStatsErrorStatus, status);
      store.refreshState();
      fixture.detectChanges();

      expect(routerMock.navigate).not.toHaveBeenCalled();
    }
  });

  it('goes back to the club page', () => {
    const { fixture, routerMock } = connected();

    fixture.componentInstance.backToTraining();

    expect(routerMock.navigate).toHaveBeenCalledWith(['/admin/training/ABCD']);
  });
});

import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { loadClubMemberStats } from 'src/app/store/training/training.stats.actions';
import { TrainingMemberStatsDto } from 'src/app/store/training/training.models';
import {
  selectMemberStats,
  selectMemberStatsLoading,
  selectOwnStatsSeasonId,
} from 'src/app/store/training/training.selectors';
import { PlayerTrainingStatsPage } from './player-training-stats-page';

const STATS: TrainingMemberStatsDto = {
  memberId: 'mb1',
  name: 'Lucie',
  season: {
    id: '2026-09-01',
    name: 'Saison 2026-2027',
    from: '2026-09-01',
    to: '2027-09-01',
    manual: false,
  },
  seasons: [
    {
      id: '2026-09-01',
      name: 'Saison 2026-2027',
      from: '2026-09-01',
      to: '2027-09-01',
      manual: false,
    },
  ],
  clubRank: 5,
  clubSize: 12,
  clubTarget: null,
  badges: [],
  sessionsPlayed: 8,
  sessionsTotal: 8,
  played: 29,
  wins: 14,
  losses: 15,
  points: 236,
  pointsAgainst: 246,
  goalAverage: -10,
  bestStreak: 4,
  currentStreak: 0,
  form: [],
  partners: [],
  opponents: [],
  history: [],
};

function setup(stats: TrainingMemberStatsDto | null = STATS) {
  const activatedRoute = {
    paramMap: of(convertToParamMap({ clubCode: 'PALET-LYON', memberCode: '6195' })),
  } as unknown as ActivatedRoute;
  const routerMock = { navigate: vi.fn() };

  TestBed.configureTestingModule({
    imports: [PlayerTrainingStatsPage],
    providers: [
      { provide: ActivatedRoute, useValue: activatedRoute },
      { provide: Router, useValue: routerMock },
      provideMockStore({
        selectors: [
          { selector: selectMemberStats, value: stats },
          { selector: selectMemberStatsLoading, value: false },
          { selector: selectOwnStatsSeasonId, value: null },
        ],
      }),
    ],
  });

  const store = TestBed.inject(MockStore);
  const dispatchSpy = vi.spyOn(store, 'dispatch');
  const fixture = TestBed.createComponent(PlayerTrainingStatsPage);
  fixture.detectChanges();
  return { fixture, store, routerMock, dispatchSpy };
}

describe('PlayerTrainingStatsPage', () => {
  it('loads own stats with the club and member codes of the route', () => {
    const { dispatchSpy } = setup();

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadClubMemberStats({ clubCode: 'PALET-LYON', memberCode: '6195' }),
    );
    expect(dispatchSpy).toHaveBeenCalledTimes(1);
  });

  it('shows the privacy line', () => {
    const { fixture } = setup();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.privacy')?.textContent?.trim()).toContain(
      "Ces statistiques ne sont visibles que par vous et l'administrateur du club.",
    );
    expect(element.querySelector('app-training-member-stats')).not.toBeNull();
  });

  it('reloads with the season picked', () => {
    const { fixture, dispatchSpy } = setup();
    dispatchSpy.mockClear();

    fixture.componentInstance.changePeriod('all');

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadClubMemberStats({ clubCode: 'PALET-LYON', memberCode: '6195', seasonId: 'all' }),
    );
  });

  it('says the statistics are unavailable when there are none', () => {
    const { fixture } = setup(null);
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('.empty')?.textContent?.trim()).toBe(
      'Vos statistiques ne sont pas disponibles.',
    );
    // A guest has no statistics: nothing else than the message and the way back.
    expect(element.querySelector('app-back-link')).not.toBeNull();
    expect(element.querySelector('.privacy')).toBeNull();
    expect(element.querySelector('app-input-select')).toBeNull();
    expect(element.querySelector('app-player-header')).toBeNull();
  });

  it('keeps the header and the period while the statistics load', () => {
    const { fixture, store } = setup(null);
    store.overrideSelector(selectMemberStatsLoading, true);
    store.refreshState();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('app-skeleton')).not.toBeNull();
    expect(element.querySelector('.empty')).toBeNull();
    expect(element.querySelector('app-player-header')).not.toBeNull();
  });

  it('shows the loader and keeps the last season picked until it answers', () => {
    const { fixture, store } = setup();
    // The previous season stays in the store while the one picked last loads.
    store.overrideSelector(selectMemberStatsLoading, true);
    store.overrideSelector(selectOwnStatsSeasonId, 'all');
    store.refreshState();
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('app-skeleton')).not.toBeNull();
    expect(element.querySelector('app-training-member-stats')).toBeNull();
    expect(fixture.componentInstance.selectedPeriod()).toBe('all');
    expect(fixture.componentInstance.eyebrow()).toBe('Mes statistiques · Toutes les séances');
  });

  it('shows the season of the statistics once loaded', () => {
    const { fixture, store } = setup();
    store.overrideSelector(selectOwnStatsSeasonId, 'all');
    store.refreshState();
    fixture.detectChanges();

    // A refused pick: the statistics on screen are still those of their own season.
    expect(fixture.componentInstance.selectedPeriod()).toBe('2026-09-01');
    expect(fixture.componentInstance.eyebrow()).toBe('Mes statistiques · Saison 2026-2027');
  });

  it('goes back to the club page', () => {
    const { fixture, routerMock } = setup();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('app-back-link')?.textContent).toContain('Retour au club');
    fixture.componentInstance.backToClub();

    expect(routerMock.navigate).toHaveBeenCalledWith(['/player/training', 'PALET-LYON', '6195']);
  });
});

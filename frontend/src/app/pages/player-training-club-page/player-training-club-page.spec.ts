import { Dialog } from '@angular/cdk/dialog';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { TrainingNotRegisteredPopup } from 'src/app/modales/training-not-registered-popup/training-not-registered-popup';
import {
  loadMoreTrainingClubSessions,
  loadTrainingClubView,
} from 'src/app/store/training/training.actions';
import {
  TrainingClubRankingDto,
  TrainingClubViewDto,
  TrainingClubViewOwner,
  TrainingClubViewSessionDto,
  TrainingMemberStatsDto,
} from 'src/app/store/training/training.models';
import {
  selectClubRanking,
  selectClubRankingLoading,
  selectMemberStats,
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewIsLoading,
  selectTrainingClubViewMoreError,
  selectTrainingClubViewMoreLoading,
  selectTrainingClubViewOwner,
} from 'src/app/store/training/training.selectors';
import {
  loadClubMemberRanking,
  loadClubMemberStats,
} from 'src/app/store/training/training.stats.actions';
import { PlayerTrainingClubPage } from './player-training-club-page';

function session(overrides: Partial<TrainingClubViewSessionDto>): TrainingClubViewSessionDto {
  return {
    code: '111111',
    name: null,
    date: '2026-12-17T18:30:00.000Z',
    status: 'OPEN',
    participantsCount: 6,
    participated: true,
    participantCode: '4821',
    result: null,
    ...overrides,
  };
}

function view(sessions: TrainingClubViewSessionDto[], pastTotal = 2): TrainingClubViewDto {
  return {
    clubName: 'Palet Lyon',
    memberId: 'mb1',
    memberName: 'Lucie',
    sessions,
    pastTotal,
    focusSession: null,
  };
}

const VIEW = view([
  session({ code: '111111', name: 'Tournoi du jeudi' }),
  session({ code: '222222', name: null, participated: false, participantCode: null }),
  session({
    code: '333333',
    name: 'Séance de rentrée',
    status: 'CLOSED',
    result: { played: 5, wins: 3, losses: 2, rank: 2, of: 8 },
  }),
  session({
    code: '444444',
    name: 'Séance ratée',
    status: 'CLOSED',
    participated: false,
    participantCode: null,
  }),
]);

const STATS = {
  memberId: 'mb1',
  name: 'Lucie',
  season: null,
  clubRank: 2,
  clubSize: 8,
  clubTarget: { rank: 1, wins: 12, goalAverage: 30 },
  sessionsPlayed: 3,
  sessionsTotal: 4,
  played: 10,
  wins: 6,
  losses: 4,
  goalAverage: 12,
  currentStreak: 0,
  form: [],
  history: [],
} as unknown as TrainingMemberStatsDto;

const RANKING = {
  seasons: [],
  seasonId: 'all',
  sessionCount: 3,
  lastSessionDate: null,
  entries: [
    {
      memberId: 'mb1',
      name: 'Lucie',
      wins: 6,
      losses: 4,
      points: 60,
      pointsAgainst: 48,
      goalAverage: 12,
      sessionsPlayed: 3,
    },
  ],
} as TrainingClubRankingDto;

function setup(
  options: {
    view?: TrainingClubViewDto | null;
    loading?: boolean;
    error?: string | null;
    owner?: TrainingClubViewOwner | null;
    stats?: TrainingMemberStatsDto | null;
    moreError?: string | null;
    tab?: 'sessions' | 'ranking';
  } = {},
) {
  const {
    view: shown = VIEW,
    loading = false,
    error = null,
    owner = null,
    stats = STATS,
    moreError = null,
    tab = 'sessions',
  } = options;
  const routerMock = { navigate: vi.fn() };
  const dialogMock = { open: vi.fn() };
  TestBed.configureTestingModule({
    imports: [PlayerTrainingClubPage],
    providers: [
      {
        provide: ActivatedRoute,
        useValue: {
          paramMap: of(convertToParamMap({ clubCode: 'PALET-LYON', memberCode: '7KQ2' })),
        },
      },
      { provide: Router, useValue: routerMock },
      { provide: Dialog, useValue: dialogMock },
      provideMockStore({
        selectors: [
          { selector: selectTrainingClubView, value: shown },
          { selector: selectTrainingClubViewIsLoading, value: loading },
          { selector: selectTrainingClubViewError, value: error },
          { selector: selectTrainingClubViewOwner, value: owner },
          { selector: selectTrainingClubViewMoreLoading, value: false },
          { selector: selectTrainingClubViewMoreError, value: moreError },
          { selector: selectMemberStats, value: stats },
          { selector: selectClubRanking, value: RANKING },
          { selector: selectClubRankingLoading, value: false },
        ],
      }),
    ],
  });
  const dispatchSpy = vi.spyOn(TestBed.inject(MockStore), 'dispatch');
  const fixture = TestBed.createComponent(PlayerTrainingClubPage);
  // The page opens on the ranking: the specs open the tab they exercise.
  fixture.componentInstance.showTab(tab);
  fixture.detectChanges();
  const host = fixture.nativeElement as HTMLElement;
  const clickButton = (root: ParentNode, label: string) =>
    Array.from(root.querySelectorAll<HTMLElement>('app-button'))
      .find((button) => button.textContent?.includes(label))
      ?.querySelector<HTMLElement>('.button')
      ?.click();
  return { fixture, host, routerMock, dialogMock, dispatchSpy, clickButton };
}

describe('PlayerTrainingClubPage', () => {
  it('loads the club view, the statistics and the ranking with the route codes', () => {
    const { dispatchSpy } = setup();

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
    expect(dispatchSpy).toHaveBeenCalledWith(
      loadClubMemberStats({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
    expect(dispatchSpy).toHaveBeenCalledWith(
      loadClubMemberRanking({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
  });

  it('reuses the view just loaded for the same codes (by the sign-in popup)', () => {
    const { dispatchSpy } = setup({
      owner: { clubCode: 'PALET-LYON', memberCode: '7KQ2', loadedAt: Date.now() },
    });

    expect(dispatchSpy).not.toHaveBeenCalledWith(
      expect.objectContaining({ type: loadTrainingClubView.type }),
    );
    expect(dispatchSpy).toHaveBeenCalledWith(
      loadClubMemberStats({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
  });

  it('reloads the view of other codes', () => {
    const { dispatchSpy } = setup({
      owner: { clubCode: 'PALET-LYON', memberCode: '0001', loadedAt: Date.now() },
    });

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
  });

  it('reloads the view of the same codes once it is no longer fresh', () => {
    const { dispatchSpy } = setup({
      owner: { clubCode: 'PALET-LYON', memberCode: '7KQ2', loadedAt: Date.now() - 60_000 },
    });

    expect(dispatchSpy).toHaveBeenCalledWith(
      loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
    );
  });

  it('shows a loading state while loading', () => {
    const { host } = setup({ view: null, loading: true });

    expect(host.querySelector('app-page-state .page-state')?.classList).toContain('loading');
  });

  it('shows the error with a way to type the codes again', () => {
    const { host, routerMock, clickButton } = setup({
      view: null,
      error: 'Code club ou code joueur incorrect.',
    });

    expect(host.textContent).toContain('Code club ou code joueur incorrect.');
    clickButton(host, 'Ressaisir mes codes');
    expect(routerMock.navigate).toHaveBeenCalledWith(['/player/training']);
  });

  it('shows the header, one card per open session and the history', () => {
    const { host } = setup();

    expect(host.querySelector('app-training-club-hero')?.textContent).toContain('Palet Lyon');
    expect(host.querySelector('app-training-club-hero')?.textContent).toContain('Lucie');
    const open = host.querySelectorAll('app-training-club-open-session');
    expect(open).toHaveLength(2);
    expect(open[0].textContent).toContain('Tournoi du jeudi');
    expect(open[1].textContent).toContain('jeu. 17/12');
    expect(host.querySelectorAll('app-training-club-history .row')).toHaveLength(2);
  });

  describe('open sessions', () => {
    const fifteen = view(
      Array.from({ length: 15 }, (_, index) =>
        session({ code: `O${index}`, name: `Séance ${index}` }),
      ),
    );

    it('shows only 3 open sessions and the toggle with the hidden count', () => {
      const { host } = setup({ view: fifteen });

      expect(host.querySelectorAll('app-training-club-open-session')).toHaveLength(3);
      expect(host.querySelector('.open-toggle')?.textContent).toContain(
        'Voir les 12 autres séances ouvertes',
      );
    });

    it('shows every open session after the toggle, and hides them again', () => {
      const { host, fixture, clickButton } = setup({ view: fifteen });

      clickButton(host, 'Voir les 12 autres séances ouvertes');
      fixture.detectChanges();
      expect(host.querySelectorAll('app-training-club-open-session')).toHaveLength(15);

      clickButton(host, 'Masquer les autres séances ouvertes');
      fixture.detectChanges();
      expect(host.querySelectorAll('app-training-club-open-session')).toHaveLength(3);
    });

    it('hides the toggle with 3 or fewer open sessions', () => {
      const { host } = setup({
        view: view([session({ code: 'A' }), session({ code: 'B' }), session({ code: 'C' })]),
      });

      expect(host.querySelector('.open-toggle')).toBeNull();
    });
  });

  describe('navigation', () => {
    it('joins a session the player takes part in', () => {
      const { host, routerMock, clickButton } = setup();

      clickButton(host.querySelectorAll('app-training-club-open-session')[0], 'Rejoindre');

      expect(routerMock.navigate).toHaveBeenCalledWith([
        '/player/training',
        'PALET-LYON',
        '7KQ2',
        'session',
        '111111',
      ]);
    });

    it('follows an open session as a spectator', () => {
      const { host, routerMock, clickButton } = setup();

      clickButton(host.querySelectorAll('app-training-club-open-session')[0], 'Spectateur');

      expect(routerMock.navigate).toHaveBeenCalledWith(['/spectateur/training', '111111']);
    });

    it('opens the ranking of a past session on the spectator page, played or not', () => {
      const { host, routerMock, clickButton } = setup();
      const rows = host.querySelectorAll('app-training-club-history .row');

      clickButton(rows[0], 'Classement');
      clickButton(rows[1], 'Classement');

      expect(routerMock.navigate).toHaveBeenNthCalledWith(1, ['/spectateur/training', '333333']);
      expect(routerMock.navigate).toHaveBeenNthCalledWith(2, ['/spectateur/training', '444444']);
    });

    it('opens the matches of a past session on the player session page', () => {
      const { host, routerMock, clickButton } = setup();

      clickButton(host.querySelectorAll('app-training-club-history .row')[0], 'Mes matchs');

      expect(routerMock.navigate).toHaveBeenCalledWith([
        '/player/training',
        'PALET-LYON',
        '7KQ2',
        'session',
        '333333',
      ]);
    });

    it('opens the statistics from the header', () => {
      const { host, routerMock, clickButton } = setup();

      clickButton(host.querySelector('app-training-club-hero')!, 'Mes statistiques');

      expect(routerMock.navigate).toHaveBeenCalledWith([
        '/player/training',
        'PALET-LYON',
        '7KQ2',
        'stats',
      ]);
    });
  });

  describe('join flow', () => {
    it('asks the view again, then explains, for a session the player is still not registered to', () => {
      const { fixture, host, routerMock, dialogMock, dispatchSpy, clickButton } = setup();
      dispatchSpy.mockClear();

      clickButton(host.querySelectorAll('app-training-club-open-session')[1], 'Rejoindre');
      fixture.detectChanges();

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
      );
      expect(routerMock.navigate).not.toHaveBeenCalled();
      expect(dialogMock.open).toHaveBeenCalledWith(
        TrainingNotRegisteredPopup,
        expect.objectContaining({ data: { sessionLabel: 'jeu. 17/12' } }),
      );
    });

    it('joins without a refresh once the admin has registered the player', () => {
      const { fixture, host, routerMock, dialogMock, clickButton } = setup();
      const refreshed: TrainingClubViewDto = {
        ...VIEW,
        sessions: VIEW.sessions.map((candidate) =>
          candidate.code === '222222'
            ? { ...candidate, participated: true, participantCode: '9999' }
            : candidate,
        ),
      };
      const store = TestBed.inject(MockStore);

      clickButton(host.querySelectorAll('app-training-club-open-session')[1], 'Rejoindre');
      store.overrideSelector(selectTrainingClubView, refreshed);
      store.refreshState();
      fixture.detectChanges();

      expect(dialogMock.open).not.toHaveBeenCalled();
      expect(routerMock.navigate).toHaveBeenCalledWith([
        '/player/training',
        'PALET-LYON',
        '7KQ2',
        'session',
        '222222',
      ]);
    });
  });

  describe('history and ranking', () => {
    it('dispatches loadMore from the history', () => {
      const { host, dispatchSpy, clickButton } = setup({ view: { ...VIEW, pastTotal: 25 } });

      clickButton(host.querySelector('app-training-club-history')!, 'séances de plus');

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadMoreTrainingClubSessions({ clubCode: 'PALET-LYON', memberCode: '7KQ2' }),
      );
    });

    it('shows the load more error under the history', () => {
      const { host } = setup({
        view: { ...VIEW, pastTotal: 25 },
        moreError: 'Réseau indisponible',
      });

      expect(host.querySelector('app-training-club-history .error')?.textContent).toContain(
        'Réseau indisponible',
      );
    });

    it('opens on the ranking and shows the sessions tab content only when selected', () => {
      const { host, fixture, clickButton } = setup({ tab: 'ranking' });
      expect(host.querySelector('app-training-club-ranking')).not.toBeNull();
      expect(host.querySelector('app-training-club-history')).toBeNull();

      clickButton(host.querySelector('.tabs')!, 'Séances');
      fixture.detectChanges();

      expect(host.querySelector('app-training-club-history')).not.toBeNull();
      expect(host.querySelector('app-training-club-ranking')).toBeNull();

      clickButton(host.querySelector('.tabs')!, 'Classement du club');
      fixture.detectChanges();

      expect(host.querySelector('app-training-club-ranking')).not.toBeNull();
    });

    it('lists the ranking tab before the sessions tab', () => {
      const { host } = setup({ tab: 'ranking' });

      const labels = Array.from(host.querySelectorAll('.tabs app-button')).map((tab) =>
        tab.textContent?.trim(),
      );

      expect(labels[0]).toContain('Classement du club');
      expect(labels[1]).toContain('Séances');
    });

    it('dispatches the ranking load with the picked season', () => {
      const { host, dispatchSpy } = setup({ tab: 'ranking' });

      const select = host.querySelector('app-training-club-ranking select')!;
      select.innerHTML = '<option value="all">Toutes les séances</option>';
      (select as HTMLSelectElement).value = 'all';
      select.dispatchEvent(new Event('change'));

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadClubMemberRanking({ clubCode: 'PALET-LYON', memberCode: '7KQ2', seasonId: 'all' }),
      );
    });
  });

  it('shows empty states without open session or history', () => {
    const { host } = setup({ view: view([], 0) });

    expect(host.textContent).toContain('Aucune séance ouverte pour le moment.');
    expect(host.textContent).toContain("Aucune séance pour l'instant.");
  });

  it('shows the header without figures while the statistics load', () => {
    const { host } = setup({ stats: null });

    expect(host.querySelector('app-training-club-hero')?.textContent).toContain('Lucie');
    expect(host.querySelector('app-training-club-hero .figures')).toBeNull();
  });

  it('ignores the statistics of another player left in the store', () => {
    const { host } = setup({ stats: { ...STATS, memberId: 'other' } });

    expect(host.querySelector('app-training-club-hero .figures')).toBeNull();
  });
});

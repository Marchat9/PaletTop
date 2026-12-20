import { Dialog } from '@angular/cdk/dialog';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, Router } from '@angular/router';
import { Actions } from '@ngrx/effects';
import { Action } from '@ngrx/store';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import {
  loadTrainingClubView,
  loadTrainingParticipantCurrentMatch,
} from 'src/app/store/training/training.actions';
import { loadTrainingClubLeaderboard } from 'src/app/store/training/training.session.actions';
import { resyncRequested } from 'src/app/store/realtime/realtime.actions';
import { updateTrainingScore } from 'src/app/store/training/training.match.actions';
import {
  TrainingAdminSession,
  TrainingClubLeaderboardEntryDto,
  TrainingClubViewDto,
  TrainingClubViewOwner,
  TrainingClubViewSessionDto,
  TrainingCurrentMatchDto,
  TrainingMatchDto,
  TrainingMatchStatus,
  TrainingMemberStatsDto,
  TrainingRoundDto,
  TrainingSessionPublicDto,
} from 'src/app/store/training/training.models';
import {
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingSessionData,
  selectStartTrainingMatchError,
  selectStartTrainingMatchLoading,
  selectTrainingClubLeaderboard,
  selectTrainingLeaderboard,
  selectTrainingParticipantCurrentMatch,
  selectTrainingParticipantCurrentMatchError,
  selectTrainingParticipantCurrentMatchIsLoading,
  selectTrainingParticipantHistory,
  selectUpdateTrainingScoreError,
  selectValidateTrainingMatchError,
  selectTrainingParticipantAwaitingResync,
  selectValidateTrainingMatchLoading,
  selectMemberStats,
  selectMemberStatsLive,
  selectCurrentTrainingSessionIsLoading,
  selectTrainingRounds,
  selectTrainingRoundsIsLoading,
  selectTrainingClubView,
  selectTrainingClubViewError,
  selectTrainingClubViewIsLoading,
  selectTrainingClubViewOwner,
} from 'src/app/store/training/training.selectors';
import { trainingSessionLabel } from 'src/app/utils/training-session-label.util';
import { loadOwnStats } from 'src/app/store/training/training.stats.actions';
import { addNotification, setLocalStorageData } from 'src/app/store/app-config/app-config.actions';
import { Notification, SeenTrainingBadgesEntry } from 'src/app/store/app-config/app-config.model';
import {
  SEEN_TRAINING_BADGES_STORAGE_KEY,
  selectSeenTrainingBadges,
} from 'src/app/store/app-config/app-config.selectors';
import { PlayerTrainingSessionPage } from './player-training-session-page';
import { historyToResults, liveStatsCheckpoint } from './player-training-session-page.utils';

const ME = { id: 'p1', name: 'Jean Dubois', memberId: 'mb1' };

function buildSession(): TrainingSessionPublicDto {
  return {
    id: 's1',
    code: '1234',
    name: null,
    date: new Date().toISOString(),
    status: 'OPEN',
    playersPerTeam: 2,
    allowedTeamSizes: [1, 2],
    preferTargetTeamSize: false,
    plateCount: 4,
    teamComposition: 'RANDOM',
    avoidSamePartnerConsecutive: true,
    avoidSameOpponentConsecutive: true,
    pointsPerGame: 13,
    createdAt: new Date().toISOString(),
    participants: [{ id: 'p1', name: 'Jean Dubois', status: 'PRESENT' }],
    teams: [],
  };
}

/** The participant is in team B: their score is therefore `scoreB`. */
function buildCurrentMatch(): TrainingCurrentMatchDto {
  return {
    participant: ME,
    roundNumber: 3,
    sitOut: false,
    match: {
      id: 'm1',
      status: 'ONGOING',
      isBye: false,
      scoreA: 4,
      scoreB: 7,
      teamA: {
        id: 'tA',
        kind: 'EPHEMERAL',
        members: [
          { id: 'p3', name: 'Luc Béguin' },
          { id: 'p4', name: 'Claire Ozanne' },
        ],
      },
      teamB: {
        id: 'tB',
        kind: 'EPHEMERAL',
        members: [
          { id: 'p1', name: 'Jean Dubois' },
          { id: 'p2', name: 'Marie Lefèvre' },
        ],
      },
    },
  };
}

function roundMatch(id: string, status: TrainingMatchStatus, isBye = false): TrainingMatchDto {
  return {
    id,
    status,
    isBye,
    scoreA: 0,
    scoreB: 0,
    teamA: { id: `${id}-A`, kind: 'EPHEMERAL', members: [] },
    teamB: isBye ? null : { id: `${id}-B`, kind: 'EPHEMERAL', members: [] },
  };
}

/** A round whose matches have these statuses. */
function buildRound(roundNumber: number, statuses: TrainingMatchStatus[]): TrainingRoundDto {
  return {
    id: `r${roundNumber}`,
    roundNumber,
    status: 'OPEN',
    matches: statuses.map((status, index) => roundMatch(`r${roundNumber}m${index}`, status)),
  };
}

/** Query string of the page URL: the training whose admin page sent the player here, if any. */
interface PlayerPageQuery {
  adminTraining?: string;
}

/** The session of the page as the club view lists it: the player is registered, code 4821. */
function clubViewSession(
  overrides: Partial<TrainingClubViewSessionDto> = {},
): TrainingClubViewSessionDto {
  return {
    code: '1234',
    name: null,
    date: new Date().toISOString(),
    status: 'OPEN',
    participantsCount: 6,
    participated: true,
    participantCode: '4821',
    result: null,
    ...overrides,
  };
}

function buildClubView(sessions: TrainingClubViewSessionDto[] = [clubViewSession()]) {
  return {
    clubName: 'Palet Lyon',
    memberId: 'mb1',
    memberName: 'Jean Dubois',
    sessions,
    pastTotal: 0,
    focusSession: null,
  } satisfies TrainingClubViewDto;
}

/** The club view the page reads the participant code from. */
interface ClubViewState {
  view?: TrainingClubViewDto | null;
  isLoading?: boolean;
  error?: string | null;
  /** Codes the view in memory was loaded for: none by default, as on a first visit. */
  owner?: TrainingClubViewOwner | null;
  /** Extra route params: an old link would still carry a participant code. */
  extraParams?: Record<string, string>;
  /** A guest's link: the codes of the session only, no club. */
  guest?: boolean;
}

function setup(
  currentMatch: TrainingCurrentMatchDto | null = buildCurrentMatch(),
  session: TrainingSessionPublicDto = buildSession(),
  queryParams: PlayerPageQuery = {},
  adminInformations: TrainingAdminSession | null = null,
  rounds: TrainingRoundDto[] = [buildRound(1, ['VALIDATED', 'VALIDATED'])],
  clubView: ClubViewState = {},
) {
  const activatedRoute = {
    paramMap: of(
      convertToParamMap(
        clubView.guest
          ? { sessionCode: '1234', participantCode: '2260' }
          : {
              clubCode: 'PALET-LYON',
              memberCode: '6195',
              sessionCode: '1234',
              ...clubView.extraParams,
            },
      ),
    ),
    queryParamMap: of(convertToParamMap(queryParams)),
  } as unknown as ActivatedRoute;
  const routerMock = { navigate: vi.fn() };
  const actions$ = new Subject<Action>();

  TestBed.configureTestingModule({
    imports: [PlayerTrainingSessionPage],
    providers: [
      { provide: ActivatedRoute, useValue: activatedRoute },
      { provide: Router, useValue: routerMock },
      { provide: Actions, useValue: actions$ },
      provideMockStore({
        selectors: [
          { selector: selectTrainingParticipantCurrentMatch, value: currentMatch },
          { selector: selectCurrentTrainingSessionData, value: session },
          { selector: selectTrainingParticipantHistory, value: [] },
          {
            selector: selectTrainingLeaderboard,
            value: [
              {
                participantId: 'p2',
                name: 'Marie Lefèvre',
                wins: 3,
                losses: 1,
                points: 34,
                pointsAgainst: 28,
                goalAverage: 6,
              },
              {
                participantId: 'p1',
                name: 'Jean Dubois',
                wins: 2,
                losses: 1,
                points: 27,
                pointsAgainst: 23,
                goalAverage: 4,
              },
            ],
          },
          {
            selector: selectTrainingClubLeaderboard,
            value: [
              {
                memberId: 'mb9',
                name: 'Luc Béguin',
                wins: 9,
                losses: 1,
                points: 110,
                pointsAgainst: 92,
                goalAverage: 18,
                sessionsPlayed: 5,
              },
              {
                memberId: 'mb1',
                name: 'Jean Dubois',
                wins: 7,
                losses: 1,
                points: 95,
                pointsAgainst: 81,
                goalAverage: 14,
                sessionsPlayed: 4,
              },
              {
                memberId: 'mb2',
                name: 'Marie Lefèvre',
                wins: 2,
                losses: 1,
                points: 40,
                pointsAgainst: 36,
                goalAverage: 4,
                sessionsPlayed: 2,
              },
            ],
          },
          { selector: selectTrainingParticipantCurrentMatchIsLoading, value: false },
          { selector: selectTrainingParticipantCurrentMatchError, value: null },
          { selector: selectStartTrainingMatchLoading, value: false },
          { selector: selectStartTrainingMatchError, value: null },
          { selector: selectUpdateTrainingScoreError, value: null },
          { selector: selectValidateTrainingMatchLoading, value: false },
          { selector: selectValidateTrainingMatchError, value: null },
          { selector: selectTrainingParticipantAwaitingResync, value: false },
          { selector: selectCurrentTrainingAdminInformations, value: adminInformations },
          { selector: selectMemberStats, value: null },
          { selector: selectMemberStatsLive, value: false },
          { selector: selectSeenTrainingBadges, value: [] },
          { selector: selectTrainingRounds, value: rounds },
          { selector: selectTrainingRoundsIsLoading, value: false },
          { selector: selectCurrentTrainingSessionIsLoading, value: false },
          {
            selector: selectTrainingClubView,
            value: clubView.view === undefined ? buildClubView() : clubView.view,
          },
          { selector: selectTrainingClubViewIsLoading, value: clubView.isLoading ?? false },
          { selector: selectTrainingClubViewError, value: clubView.error ?? null },
          { selector: selectTrainingClubViewOwner, value: clubView.owner ?? null },
        ],
      }),
    ],
  });

  const fixture = TestBed.createComponent(PlayerTrainingSessionPage);
  const store = TestBed.inject(MockStore);
  fixture.detectChanges();

  return { fixture, store, routerMock, actions$ };
}

function buildOwnStats(): TrainingMemberStatsDto {
  return {
    memberId: 'mb1',
    name: 'Jean Dubois',
    season: {
      id: '2026-09-01',
      name: 'Saison 2026-2027',
      from: '2026-09-01',
      to: '2027-09-01',
      manual: false,
    },
    seasons: [],
    clubRank: 2,
    clubSize: 3,
    clubTarget: null,
    badges: [
      { key: 'streak', tier: 0, value: 3, next: 5 },
      { key: 'social', tier: 1, value: 10, next: 15 },
      { key: 'unbeaten', tier: -1, value: 0, next: 1 },
    ],
    sessionsPlayed: 4,
    sessionsTotal: 5,
    played: 8,
    wins: 7,
    losses: 1,
    points: 95,
    pointsAgainst: 81,
    goalAverage: 14,
    bestStreak: 5,
    currentStreak: 3,
    form: [],
    partners: [],
    opponents: [],
    history: [],
  };
}

interface PageContext {
  fixture: ComponentFixture<PlayerTrainingSessionPage>;
  store: MockStore;
}

/** The own stats arrive after the page opened, with what the device has already seen. */
function receiveOwnStats(
  context: PageContext,
  seen: SeenTrainingBadgesEntry[],
  stats: TrainingMemberStatsDto = buildOwnStats(),
  live = false,
) {
  const dispatchSpy = vi.spyOn(context.store, 'dispatch');
  context.store.overrideSelector(selectSeenTrainingBadges, seen);
  context.store.overrideSelector(selectMemberStats, stats);
  context.store.overrideSelector(selectMemberStatsLive, live);
  context.store.refreshState();
  context.fixture.detectChanges();
  return dispatchSpy;
}

/** What the websocket brings in: new rounds and match statuses, or the session status. */
function receiveLive(
  context: PageContext,
  rounds: TrainingRoundDto[],
  session: TrainingSessionPublicDto = buildSession(),
) {
  context.store.overrideSelector(selectTrainingRounds, rounds);
  context.store.overrideSelector(selectCurrentTrainingSessionData, session);
  context.store.refreshState();
  context.fixture.detectChanges();
}

/** What the tests read from a `dispatch` spy: the actions it was called with. */
interface DispatchCalls {
  mock: { calls: unknown[][] };
}

/** The payload of a dispatched `addNotification`. */
interface NotificationAction extends Action {
  notification: Notification;
}

function countOf(dispatchSpy: DispatchCalls, type: string): number {
  return dispatchSpy.mock.calls.filter(([action]) => (action as Action).type === type).length;
}

function clubEntry(
  memberId: string,
  wins: number,
  goalAverage: number,
  points: number,
): TrainingClubLeaderboardEntryDto {
  return {
    memberId,
    name: memberId,
    wins,
    losses: 1,
    points,
    pointsAgainst: points - goalAverage,
    goalAverage,
    sessionsPlayed: 3,
  };
}

describe('historyToResults', () => {
  it('nomme toute mon équipe, coéquipiers compris', () => {
    const [result] = historyToResults([buildCurrentMatch().match!], ME.id);

    expect(result.myLabel).toBe('Jean Dubois · Marie Lefèvre');
    expect(result.opponentLabel).toBe('Luc Béguin · Claire Ozanne');
  });
});

describe('liveStatsCheckpoint', () => {
  it('is the finished last round, or the closed session', () => {
    expect(liveStatsCheckpoint('OPEN', [])).toBeNull();
    expect(liveStatsCheckpoint('OPEN', [buildRound(1, ['VALIDATED'])])).toBe('round:r1');
    expect(
      liveStatsCheckpoint('OPEN', [
        buildRound(2, ['VALIDATED', 'ENDED']),
        buildRound(1, ['VALIDATED']),
      ]),
    ).toBeNull();
    expect(liveStatsCheckpoint('CLOSED', [buildRound(1, ['ONGOING'])])).toBe('closed');
  });

  it('is not reached by a round made only of byes', () => {
    const round = buildRound(1, []);
    expect(
      liveStatsCheckpoint('OPEN', [{ ...round, matches: [roundMatch('bye', 'PENDING', true)] }]),
    ).toBeNull();
  });
});

describe('PlayerTrainingSessionPage', () => {
  describe('accès invité', () => {
    const guestSetup = () =>
      setup(undefined, undefined, undefined, undefined, undefined, { guest: true });

    it('joue avec le code de l’URL, sans charger de vue club', () => {
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      const { fixture } = guestSetup();

      expect(fixture.componentInstance.participantCode()).toBe('2260');
      expect(countOf(dispatchSpy, loadTrainingClubView.type)).toBe(0);
      expect(dispatchSpy).toHaveBeenCalledWith(
        loadTrainingParticipantCurrentMatch({ sessionCode: '1234', participantCode: '2260' }),
      );
      dispatchSpy.mockRestore();
    });

    it('ne charge ni ne montre le classement du club', () => {
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      const { fixture } = guestSetup();

      expect(countOf(dispatchSpy, loadTrainingClubLeaderboard.type)).toBe(0);
      expect(fixture.componentInstance.statTiles().map((tile) => tile.key)).toEqual([
        'wins',
        'points',
        'session-rank',
      ]);
      dispatchSpy.mockRestore();
    });

    it('propose de quitter la séance plutôt que de revenir au club', () => {
      const { fixture } = guestSetup();
      const element = fixture.nativeElement as HTMLElement;

      expect(element.querySelector('app-back-link')?.textContent).toContain('Quitter la séance');
      expect(element.querySelector('app-player-season-card')).toBeNull();
    });

    it('traite un membre arrivé avec son code de séance comme un invité', () => {
      // The player of the default match is a club member (ME).
      const { fixture } = guestSetup();

      expect(fixture.componentInstance.me()?.memberId).toBe('mb1');
      expect(fixture.componentInstance.seasonStats()).toBeNull();
    });
  });

  describe('accès depuis la vue club', () => {
    const NOT_REGISTERED =
      "Vous n'êtes pas inscrit à cette séance. Demandez à l'organisateur de vous inscrire.";
    const stateButton = (element: HTMLElement, label: string) =>
      [...element.querySelectorAll<HTMLElement>('app-page-state .button')].find((button) =>
        button.textContent?.includes(label),
      );
    const reloadsOf = (dispatchSpy: DispatchCalls) =>
      countOf(dispatchSpy, loadTrainingParticipantCurrentMatch.type);

    it('loads the club view of the route codes', () => {
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      setup();

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '6195', sessionCode: '1234' }),
      );
      dispatchSpy.mockRestore();
    });

    describe('club view already in memory', () => {
      const OWNER: TrainingClubViewOwner = {
        clubCode: 'PALET-LYON',
        memberCode: '6195',
        loadedAt: 0,
      };
      const clubViewLoads = (dispatchSpy: DispatchCalls) =>
        countOf(dispatchSpy, loadTrainingClubView.type);

      it('reuses the view of the same member when it lists the session as played', () => {
        const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
        const { fixture } = setup(undefined, undefined, undefined, undefined, undefined, {
          view: buildClubView([clubViewSession({ participantCode: '5555' })]),
          owner: OWNER,
        });

        expect(clubViewLoads(dispatchSpy)).toBe(0);
        expect(fixture.componentInstance.participantCode()).toBe('5555');
        expect(dispatchSpy).toHaveBeenCalledWith(
          loadTrainingParticipantCurrentMatch({ sessionCode: '1234', participantCode: '5555' }),
        );
        dispatchSpy.mockRestore();
      });

      it('reloads the view of another member', () => {
        const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
        setup(undefined, undefined, undefined, undefined, undefined, {
          owner: { ...OWNER, memberCode: '0001' },
        });

        expect(dispatchSpy).toHaveBeenCalledWith(
          loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '6195', sessionCode: '1234' }),
        );
        dispatchSpy.mockRestore();
      });

      it('reloads the view of another club', () => {
        const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
        setup(undefined, undefined, undefined, undefined, undefined, {
          owner: { ...OWNER, clubCode: 'PALET-NANTES' },
        });

        expect(clubViewLoads(dispatchSpy)).toBe(1);
        dispatchSpy.mockRestore();
      });

      it('reloads a view where the player is not registered to the session', () => {
        const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
        setup(undefined, undefined, undefined, undefined, undefined, {
          view: buildClubView([clubViewSession({ participated: false, participantCode: null })]),
          owner: OWNER,
        });

        expect(clubViewLoads(dispatchSpy)).toBe(1);
        dispatchSpy.mockRestore();
      });

      it('reloads a view that does not list the session', () => {
        const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
        setup(undefined, undefined, undefined, undefined, undefined, {
          view: buildClubView([clubViewSession({ code: '777777' })]),
          owner: OWNER,
        });

        expect(clubViewLoads(dispatchSpy)).toBe(1);
        dispatchSpy.mockRestore();
      });
    });

    it('titles the header with the session name', () => {
      const named = { ...buildSession(), name: 'Tournoi du jeudi' };
      const { fixture } = setup(undefined, named);

      expect(fixture.componentInstance.headerInfos()[0].value).toBe('Tournoi du jeudi');
    });

    it('titles an unnamed session with its day alone', () => {
      const session = buildSession();
      const { fixture } = setup(undefined, session);

      expect(fixture.componentInstance.headerInfos()[0].value).toBe(trainingSessionLabel(session));
      expect(fixture.componentInstance.headerInfos()[0].value).not.toMatch(/\d{1,2}:\d{2}/);
    });

    it('plays with the participant code the club view gives for this session', () => {
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      const { fixture } = setup(undefined, undefined, undefined, undefined, undefined, {
        view: buildClubView([
          clubViewSession({ code: '777777', participantCode: '1111' }),
          clubViewSession({ participantCode: '5555' }),
        ]),
      });

      expect(fixture.componentInstance.participantCode()).toBe('5555');
      expect(dispatchSpy).toHaveBeenCalledWith(
        loadTrainingParticipantCurrentMatch({ sessionCode: '1234', participantCode: '5555' }),
      );
      dispatchSpy.mockRestore();
    });

    it('no longer reads a participant code from the route', () => {
      const { fixture } = setup(undefined, undefined, undefined, undefined, undefined, {
        extraParams: { participantCode: '9999' },
      });

      expect(fixture.componentInstance.participantCode()).toBe('4821');
    });

    it('waits for the club view before loading the session', () => {
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      const { fixture } = setup(undefined, undefined, undefined, undefined, undefined, {
        view: null,
        isLoading: true,
      });

      expect(fixture.componentInstance.participantCode()).toBeNull();
      expect(reloadsOf(dispatchSpy)).toBe(0);
      const element = fixture.nativeElement as HTMLElement;
      expect(element.querySelector('app-page-state .page-state.loading')).not.toBeNull();
      expect(element.querySelector('app-player-header')).toBeNull();
      dispatchSpy.mockRestore();
    });

    for (const [label, sessions] of [
      ['absent from the club view', [clubViewSession({ code: '777777' })]],
      [
        'one the player did not take part in',
        [clubViewSession({ participated: false, participantCode: null })],
      ],
    ] as const) {
      it(`says the player is not registered to a session ${label}`, () => {
        const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
        const { fixture, routerMock } = setup(
          undefined,
          undefined,
          undefined,
          undefined,
          undefined,
          { view: buildClubView([...sessions]) },
        );
        const element = fixture.nativeElement as HTMLElement;

        expect(element.querySelector('app-page-state .message')?.textContent?.trim()).toBe(
          NOT_REGISTERED,
        );
        expect(element.querySelector('app-player-header')).toBeNull();
        expect(reloadsOf(dispatchSpy)).toBe(0);
        dispatchSpy.mockRestore();

        stateButton(element, 'Retour au club')!.click();

        expect(routerMock.navigate).toHaveBeenCalledWith([
          '/player/training',
          'PALET-LYON',
          '6195',
        ]);
      });
    }

    it('shows the club view failure, with a way to type the codes again', () => {
      const { fixture, routerMock } = setup(undefined, undefined, undefined, undefined, undefined, {
        view: null,
        error: 'Code club ou code joueur incorrect.',
      });
      const element = fixture.nativeElement as HTMLElement;

      expect(element.querySelector('app-page-state .message')?.textContent?.trim()).toBe(
        'Code club ou code joueur incorrect.',
      );

      stateButton(element, 'Ressaisir mes codes')!.click();

      expect(routerMock.navigate).toHaveBeenCalledWith(['/player/training']);
    });

    it('sends the player back to the club page', () => {
      const { fixture, routerMock } = setup();
      const element = fixture.nativeElement as HTMLElement;
      const backLink = [...element.querySelectorAll('app-back-link')].find((link) =>
        link.textContent?.includes('Retour au club'),
      );

      expect(backLink).toBeTruthy();
      fixture.componentInstance.backToClub();

      expect(routerMock.navigate).toHaveBeenCalledWith(['/player/training', 'PALET-LYON', '6195']);
    });

    it('sends the player to type the codes again from the session failure', () => {
      const { fixture, routerMock } = setup();

      fixture.componentInstance.retypeCodes();

      expect(routerMock.navigate).toHaveBeenCalledWith(['/player/training']);
    });
  });

  // The score entry lock is only released by a reload of the player's match: both the page entry
  // and every resync must trigger one, or the card would stay locked.
  describe('rechargement qui lève le verrou de saisie', () => {
    it("recharge le match du joueur à l'ouverture de la page", () => {
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      setup();

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadTrainingParticipantCurrentMatch({ sessionCode: '1234', participantCode: '4821' }),
      );
      dispatchSpy.mockRestore();
    });

    it('recharge le match du joueur à chaque resynchronisation', () => {
      const { store, actions$ } = setup();
      const dispatchSpy = vi.spyOn(store, 'dispatch');

      actions$.next(resyncRequested());
      actions$.next(resyncRequested());

      const reloads = dispatchSpy.mock.calls.filter(
        ([action]) =>
          (action as unknown as Action).type === loadTrainingParticipantCurrentMatch.type,
      );
      expect(reloads).toHaveLength(2);
    });
  });

  describe("retour à l'administration", () => {
    const ADMIN = { code: 'LAITON-2026', password: 'secret' };
    const FROM_ADMIN = { adminTraining: 'LAITON-2026' };
    const backButton = (element: HTMLElement) =>
      [...element.querySelectorAll('.back-link')].find((button) =>
        button.textContent?.includes("Retour à l'administration"),
      );

    it("ramène l'admin sur sa séance", () => {
      const { fixture, routerMock } = setup(undefined, undefined, FROM_ADMIN, ADMIN);

      expect(backButton(fixture.nativeElement)).toBeTruthy();

      fixture.componentInstance.backToAdmin();

      expect(routerMock.navigate).toHaveBeenCalledWith([
        '/admin/training/LAITON-2026/session/1234',
      ]);
    });

    it('reste caché pour un joueur arrivé par ses codes', () => {
      const { fixture } = setup(undefined, undefined, {}, ADMIN);

      expect(backButton(fixture.nativeElement)).toBeUndefined();
    });

    it("reste caché quand le lien est ouvert sans les accès admin de l'entraînement", () => {
      const other = { code: 'AUTRE-2026', password: 'secret' };

      for (const adminInformations of [null, other]) {
        TestBed.resetTestingModule();
        const { fixture } = setup(undefined, undefined, FROM_ADMIN, adminInformations);

        expect(backButton(fixture.nativeElement)).toBeUndefined();
      }
    });
  });

  it("identifie le camp du joueur par son appartenance à l'équipe", () => {
    const { fixture } = setup();

    const view = fixture.componentInstance.matchView();

    expect(view?.iAmTeamA).toBe(false);
    expect(view?.myScore).toBe(7);
    expect(view?.opponentScore).toBe(4);
    expect(view?.myLabel).toBe('Jean Dubois · Marie Lefèvre');
    expect(view?.opponentLabel).toBe('Luc Béguin · Claire Ozanne');
    expect(view?.subtitle).toBe('Round 3');
  });

  it('indique la plaque du match avant le round', () => {
    const match = buildCurrentMatch();
    const { fixture } = setup({ ...match, match: { ...match.match!, plateNumber: 2 } });

    expect(fixture.componentInstance.matchView()?.subtitle).toBe('Plaque N°2 · Round 3');
  });

  it('liste les coéquipiers du round sans le joueur lui-même', () => {
    const { fixture } = setup();

    expect(fixture.componentInstance.partners().map((p) => p.name)).toEqual(['Marie Lefèvre']);
  });

  it('situe le joueur dans le classement de la séance', () => {
    const { fixture } = setup();

    const tiles = fixture.componentInstance.statTiles();

    expect(tiles.find((t) => t.key === 'wins')?.value).toBe('2');
    expect(tiles.find((t) => t.key === 'points')?.value).toBe('27');
    expect(tiles.find((t) => t.key === 'session-rank')?.value).toBe('2/2');
  });

  it('situe le membre dans le classement du club, chargé à l’ouverture de la page', () => {
    const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
    const { fixture } = setup();

    expect(dispatchSpy).toHaveBeenCalledWith(loadTrainingClubLeaderboard({ sessionCode: '1234' }));
    expect(fixture.componentInstance.statTiles().find((t) => t.key === 'club-rank')?.value).toBe(
      '2/3',
    );
    dispatchSpy.mockRestore();
  });

  it('rend cliquables les encarts Séance et Club, et eux seuls', () => {
    const { fixture } = setup();

    const clickable = fixture.componentInstance
      .statTiles()
      .filter((t) => t.clickable)
      .map((t) => t.key);
    expect(clickable).toEqual(['session-rank', 'club-rank']);
  });

  it('ouvre le classement de la séance en y marquant le joueur', () => {
    const { fixture } = setup();
    const openSpy = vi
      .spyOn(TestBed.inject(Dialog), 'open')
      .mockReturnValue({ closed: new Subject<void>() } as never);

    fixture.componentInstance.onTileClicked({ key: 'session-rank', label: 'Séance', value: '2/2' });

    expect(openSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ data: { scope: 'session', highlightedId: 'p1' } }),
    );
  });

  it('remet les scores dans le sens du match quand le joueur est en équipe B', () => {
    const { fixture, store } = setup();
    const dispatchSpy = vi.spyOn(store, 'dispatch');

    fixture.componentInstance.updateScore({ myScore: 11, opponentScore: 6 });

    expect(dispatchSpy).toHaveBeenCalledWith(
      updateTrainingScore({
        sessionCode: '1234',
        matchId: 'm1',
        participantCode: '4821',
        scoreA: 6,
        scoreB: 11,
      }),
    );
  });

  // The leaderboard only lists those who played: relying on it would suggest a much smaller session
  // than it really is.
  it('se compare aux présents, pas seulement à ceux qui ont déjà joué', () => {
    const session = buildSession();
    const { fixture } = setup(buildCurrentMatch(), {
      ...session,
      participants: [
        { id: 'p1', name: 'Jean Dubois', status: 'PRESENT' },
        { id: 'p2', name: 'Marie Lefèvre', status: 'PRESENT' },
        { id: 'p3', name: 'Luc Béguin', status: 'PRESENT' },
        { id: 'p4', name: 'Claire Ozanne', status: 'PRESENT' },
        { id: 'p5', name: 'Hugo Vasseur', status: 'PRESENT' },
        { id: 'p6', name: 'Anne Morel', status: 'LEFT' },
      ],
    });

    // 5 present + 0 gone with a ranking: the test leaderboard only holds p1 and p2, both present.
    expect(fixture.componentInstance.statTiles().find((t) => t.key === 'session-rank')?.value).toBe(
      '2/5',
    );
  });

  it('annonce le repos dans le titre plutôt que « match en cours »', () => {
    const { fixture } = setup({ participant: ME, roundNumber: 3, sitOut: true, match: null });

    expect(fixture.componentInstance.matchTitle()).toBe('Au repos ce round');
  });

  it('ne titre aucun match une fois la séance close, même avec un score saisi', () => {
    const ended = buildCurrentMatch();
    ended.match!.status = 'ENDED';
    const { fixture } = setup(ended, { ...buildSession(), status: 'CLOSED' });

    expect(fixture.componentInstance.matchTitle()).toBeNull();
  });

  // A match in progress (or already validated) has nothing left to do once the session is closed:
  // the closing message replaces the match screen.
  it('masque le match en cours et affiche le message de clôture', () => {
    const { fixture } = setup(buildCurrentMatch(), { ...buildSession(), status: 'CLOSED' });

    expect(fixture.componentInstance.cardMatch()).toBeNull();
    expect(fixture.componentInstance.matchTitle()).toBeNull();
    expect(fixture.nativeElement.querySelector('.match-card-empty')?.textContent).toContain(
      'terminée',
    );
  });

  // Taken off the list by the admin (never played: the row is deleted): same message, not a rest.
  it('informe le joueur retiré de la liste', () => {
    const removed = { participant: ME, roundNumber: 3, sitOut: true, match: null };
    const { fixture } = setup(removed, { ...buildSession(), participants: [] });

    expect(fixture.componentInstance.hasLeft()).toBe(true);
    expect(fixture.componentInstance.matchTitle()).toBeNull();
    expect(fixture.nativeElement.querySelector('.match-card-empty')?.textContent).toContain(
      'parti',
    );
  });

  // Marked as gone by the admin: the player must not be left on a stale "at rest" message.
  it('informe le joueur marqué comme parti', () => {
    const gone = { participant: ME, roundNumber: 3, sitOut: true, match: null };
    const { fixture } = setup(gone, {
      ...buildSession(),
      participants: [{ id: 'p1', name: 'Jean Dubois', status: 'LEFT' }],
    });

    expect(fixture.componentInstance.hasLeft()).toBe(true);
    expect(fixture.componentInstance.cardMatch()).toBeNull();
    expect(fixture.componentInstance.matchTitle()).toBeNull();
    expect(fixture.nativeElement.querySelector('.match-card-empty')?.textContent).toContain(
      'parti',
    );
  });

  it('informe le joueur de la clôture et fige la saisie', () => {
    const pending = buildCurrentMatch();
    pending.match!.status = 'PENDING';
    const { fixture } = setup(pending, { ...buildSession(), status: 'CLOSED' });

    const element: HTMLElement = fixture.nativeElement;

    expect(fixture.componentInstance.isSessionClosed()).toBe(true);
    // The card gives way to the end of the session, with the player's rank once known.
    expect(element.querySelector('app-player-final-rank')?.textContent).toContain('terminée');
    expect(element.querySelector('app-status-pill')?.textContent).toContain('Séance terminée');
    // Starting the match is no longer accepted by the server: the button disappears.
    expect(element.querySelector('.match-card__action')).toBeNull();
  });

  // Cancelled by the super-admin: the server refuses every write, even the validation of an
  // entered score, and nothing is celebrated.
  it('shows a cancelled session as finished, without any match left to validate', () => {
    const ended = buildCurrentMatch();
    ended.match!.status = 'ENDED';
    const { fixture } = setup(ended, { ...buildSession(), status: 'CANCELLED' });
    const element: HTMLElement = fixture.nativeElement;

    expect(fixture.componentInstance.isSessionClosed()).toBe(true);
    expect(fixture.componentInstance.cardMatch()).toBeNull();
    expect(fixture.componentInstance.matchTitle()).toBeNull();
    expect(fixture.componentInstance.cardEmptyTone()).toBe('neutral');
    expect(element.querySelector('.match-card-empty')?.textContent).toContain(
      'Cette séance a été annulée.',
    );
    expect(element.querySelector('app-player-final-rank')).toBeNull();
    expect(element.querySelector('app-status-pill')?.textContent).toContain('Séance annulée');
  });

  // Closing validates the scored matches on the server: nothing is left to confirm for the player.
  it('shows no match to validate once the session is closed', () => {
    const ended = buildCurrentMatch();
    ended.match!.status = 'ENDED';
    const { fixture } = setup(ended, { ...buildSession(), status: 'CLOSED' });

    expect(fixture.componentInstance.cardMatch()).toBeNull();
    expect(fixture.nativeElement.querySelector('.match-card__validate')).toBeNull();
    expect(fixture.nativeElement.querySelector('.session-closed')).toBeNull();
  });

  it("n'affiche aucun match quand le joueur est au repos", () => {
    const { fixture } = setup({
      participant: ME,
      roundNumber: 3,
      sitOut: true,
      match: null,
    });

    expect(fixture.componentInstance.matchView()).toBeNull();
    expect(fixture.componentInstance.isSittingOut()).toBe(true);
  });

  it('ouvre le classement du club en y marquant le joueur', () => {
    const { fixture } = setup();
    const openSpy = vi
      .spyOn(TestBed.inject(Dialog), 'open')
      .mockReturnValue({ closed: new Subject<void>() } as never);

    fixture.componentInstance.openClubLeaderboard();

    expect(openSpy).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ data: { scope: 'club', highlightedId: 'mb1' } }),
    );
  });
  describe('Ma saison', () => {
    it('loads the own stats of a club member and shows « Ma saison »', () => {
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      const context = setup();

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadOwnStats({ sessionCode: '1234', participantCode: '4821' }),
      );
      dispatchSpy.mockRestore();
      receiveOwnStats(context, [{ memberId: 'mb1', tiers: ['streak:0', 'social:1'] }]);
      const element = context.fixture.nativeElement as HTMLElement;
      expect(element.querySelector('app-player-season-card')).not.toBeNull();
    });

    it('hides « Ma saison » for a guest', () => {
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      const guestMatch = buildCurrentMatch();
      const context = setup({ ...guestMatch, participant: { ...ME, memberId: null } });

      expect(dispatchSpy).not.toHaveBeenCalledWith(
        loadOwnStats({ sessionCode: '1234', participantCode: '4821' }),
      );
      dispatchSpy.mockRestore();
      receiveOwnStats(context, []);
      const element = context.fixture.nativeElement as HTMLElement;
      expect(element.querySelector('app-player-season-card')).toBeNull();
    });

    it('ignores the stats of another member still in memory', () => {
      const context = setup();
      context.store.overrideSelector(selectMemberStats, { ...buildOwnStats(), memberId: 'mb9' });
      context.store.refreshState();
      context.fixture.detectChanges();

      const element = context.fixture.nativeElement as HTMLElement;
      expect(element.querySelector('app-player-season-card')).toBeNull();
    });

    it('opens the own stats page from the club route', () => {
      const { fixture, routerMock } = setup();

      fixture.componentInstance.openStats();

      expect(routerMock.navigate).toHaveBeenCalledWith([
        '/player/training',
        'PALET-LYON',
        '6195',
        'stats',
      ]);
    });
  });

  describe('Nouveau badge', () => {
    const SEEN_BEFORE: SeenTrainingBadgesEntry[] = [
      { memberId: 'mb2', tiers: [] },
      { memberId: 'mb1', tiers: ['streak:0', 'social:0'] },
    ];

    /** The page is open and its first stats synced; the spy only sees what follows. */
    function openPage(rounds: TrainingRoundDto[]) {
      const context = setup(undefined, undefined, undefined, undefined, rounds);
      const dispatchSpy = receiveOwnStats(context, SEEN_BEFORE);
      dispatchSpy.mockClear();
      return { context, dispatchSpy };
    }

    it('only syncs the cache when the page opens, even with a tier not seen yet', () => {
      const dispatchSpy = receiveOwnStats(setup(), SEEN_BEFORE);

      expect(countOf(dispatchSpy, addNotification.type)).toBe(0);
      expect(dispatchSpy).toHaveBeenCalledWith(
        setLocalStorageData({
          key: SEEN_TRAINING_BADGES_STORAGE_KEY,
          value: [
            { memberId: 'mb2', tiers: [] },
            { memberId: 'mb1', tiers: ['streak:0', 'social:0', 'social:1'] },
          ],
        }),
      );
    });

    it('shows no toast on the first visit (only seeds the cache)', () => {
      const dispatchSpy = receiveOwnStats(setup(), []);

      expect(countOf(dispatchSpy, addNotification.type)).toBe(0);
      expect(dispatchSpy).toHaveBeenCalledWith(
        setLocalStorageData({
          key: SEEN_TRAINING_BADGES_STORAGE_KEY,
          value: [{ memberId: 'mb1', tiers: ['streak:0', 'social:1'] }],
        }),
      );
    });

    it('shows no toast and writes nothing when every tier was already seen', () => {
      const dispatchSpy = receiveOwnStats(setup(), [
        { memberId: 'mb1', tiers: ['streak:0', 'social:1'] },
      ]);

      expect(dispatchSpy).not.toHaveBeenCalled();
    });

    it('reloads the own stats once the round is over, then toasts each new tier', () => {
      const { context, dispatchSpy } = openPage([buildRound(1, ['VALIDATED'])]);
      const seen: SeenTrainingBadgesEntry[] = [
        { memberId: 'mb1', tiers: ['streak:0', 'social:1'] },
      ];
      context.store.overrideSelector(selectSeenTrainingBadges, seen);
      const withRound2 = (statuses: TrainingMatchStatus[]) => [
        buildRound(1, ['VALIDATED']),
        buildRound(2, statuses),
      ];

      receiveLive(context, withRound2(['ONGOING', 'PENDING']));
      receiveLive(context, withRound2(['VALIDATED', 'ENDED']));
      expect(countOf(dispatchSpy, loadOwnStats.type)).toBe(0);

      receiveLive(context, withRound2(['VALIDATED', 'VALIDATED']));
      expect(dispatchSpy).toHaveBeenCalledWith(
        loadOwnStats({ sessionCode: '1234', participantCode: '4821', live: true, refresh: true }),
      );
      expect(countOf(dispatchSpy, loadOwnStats.type)).toBe(1);

      const stats = buildOwnStats();
      const afterRound = receiveOwnStats(
        context,
        seen,
        {
          ...stats,
          badges: [
            { key: 'streak', tier: 1, value: 5, next: 8 },
            { key: 'social', tier: 1, value: 10, next: 15 },
            { key: 'king', tier: 0, value: 1, next: 3 },
          ],
        },
        true,
      );
      const messages = afterRound.mock.calls
        .map(([action]) => action as unknown as Action)
        .filter((action) => action.type === addNotification.type)
        .map((action) => (action as NotificationAction).notification.message);
      expect(messages).toEqual(['Nouveau badge : En feu II', 'Nouveau badge : Roi de la soirée I']);
      expect(afterRound).toHaveBeenCalledWith(
        setLocalStorageData({
          key: SEEN_TRAINING_BADGES_STORAGE_KEY,
          value: [{ memberId: 'mb1', tiers: ['streak:0', 'social:1', 'streak:1', 'king:0'] }],
        }),
      );
    });

    it('reloads once per finished round, not for a correction inside it', () => {
      const { context, dispatchSpy } = openPage([buildRound(1, ['ONGOING', 'VALIDATED'])]);

      receiveLive(context, [buildRound(1, ['VALIDATED', 'VALIDATED'])]);
      // An admin correction reopens a match then validates it again: same round, no new reload.
      receiveLive(context, [buildRound(1, ['ONGOING', 'VALIDATED'])]);
      receiveLive(context, [buildRound(1, ['VALIDATED', 'VALIDATED'])]);

      expect(countOf(dispatchSpy, loadOwnStats.type)).toBe(1);
    });

    it('ignores the byes of the round, which are never validated', () => {
      const { context, dispatchSpy } = openPage([buildRound(1, ['ONGOING'])]);
      const round = buildRound(1, ['VALIDATED']);

      receiveLive(context, [
        { ...round, matches: [...round.matches, roundMatch('bye', 'PENDING', true)] },
      ]);

      expect(countOf(dispatchSpy, loadOwnStats.type)).toBe(1);
    });

    it('reloads the own stats when the session closes', () => {
      const { context, dispatchSpy } = openPage([buildRound(1, ['VALIDATED', 'VALIDATED'])]);

      receiveLive(context, [buildRound(1, ['VALIDATED', 'VALIDATED'])], {
        ...buildSession(),
        status: 'CLOSED',
      });

      expect(dispatchSpy).toHaveBeenCalledWith(
        loadOwnStats({ sessionCode: '1234', participantCode: '4821', live: true, refresh: true }),
      );
      expect(countOf(dispatchSpy, loadOwnStats.type)).toBe(1);
    });

    it('stays silent for stats that do not come from the live refresh, even after one', () => {
      const { context } = openPage([buildRound(1, ['ONGOING'])]);
      receiveLive(context, [buildRound(1, ['VALIDATED'])]);

      // A slower, silent load answers after the live refresh was asked.
      const stats = buildOwnStats();
      const afterRound = receiveOwnStats(context, SEEN_BEFORE, {
        ...stats,
        badges: [...stats.badges, { key: 'king', tier: 0, value: 1, next: 3 }],
      });

      expect(countOf(afterRound, addNotification.type)).toBe(0);
    });

    it('stays silent when the page opens on a closed session', () => {
      // Spied before the page opens: a reload fired on opening is caught too.
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      const context = setup(undefined, { ...buildSession(), status: 'CLOSED' });
      receiveOwnStats(context, SEEN_BEFORE);

      // Only the load on opening, no live refresh.
      expect(dispatchSpy).toHaveBeenCalledWith(
        loadOwnStats({ sessionCode: '1234', participantCode: '4821' }),
      );
      expect(countOf(dispatchSpy, loadOwnStats.type)).toBe(1);
      expect(countOf(dispatchSpy, addNotification.type)).toBe(0);
      dispatchSpy.mockRestore();
    });

    it('never reloads the stats of a guest', () => {
      const guest = { ...buildCurrentMatch(), participant: { ...ME, memberId: null } };
      // Spied before the page opens: no load on opening either.
      const dispatchSpy = vi.spyOn(MockStore.prototype, 'dispatch');
      const context = setup(guest, undefined, undefined, undefined, [buildRound(1, ['ONGOING'])]);

      receiveLive(context, [buildRound(1, ['VALIDATED'])], {
        ...buildSession(),
        status: 'CLOSED',
      });

      expect(countOf(dispatchSpy, loadOwnStats.type)).toBe(0);
      dispatchSpy.mockRestore();
    });

    it('stays silent for what ended while the player was disconnected', () => {
      const { context, dispatchSpy } = openPage([buildRound(1, ['ONGOING'])]);
      const actions$ = TestBed.inject(Actions) as unknown as Subject<Action>;

      // Reconnection: the reload brings a round that ended in the meantime.
      actions$.next(resyncRequested());
      receiveLive(context, [buildRound(1, ['VALIDATED'])]);
      expect(countOf(dispatchSpy, loadOwnStats.type)).toBe(1);
      // « Ma saison » stays on screen while it refreshes.
      expect(dispatchSpy).toHaveBeenCalledWith(
        loadOwnStats({ sessionCode: '1234', participantCode: '4821', refresh: true }),
      );

      const stats = buildOwnStats();
      const afterResync = receiveOwnStats(context, SEEN_BEFORE, {
        ...stats,
        badges: [...stats.badges, { key: 'king', tier: 0, value: 1, next: 3 }],
      });
      expect(countOf(afterResync, addNotification.type)).toBe(0);
    });
  });

  it('club tile follows the new ranking', () => {
    const { fixture, store } = setup();
    // Same wins as the leader: the goal-average splits them, before the points.
    store.overrideSelector(selectTrainingClubLeaderboard, [
      clubEntry('mb9', 7, 20, 90),
      clubEntry('mb1', 7, 14, 120),
      clubEntry('mb2', 7, 14, 100),
      clubEntry('mb3', 6, 30, 140),
    ]);
    store.refreshState();
    fixture.detectChanges();

    expect(fixture.componentInstance.statTiles().find((t) => t.key === 'club-rank')?.value).toBe(
      '2/4',
    );

    store.overrideSelector(selectTrainingClubLeaderboard, [
      clubEntry('mb9', 7, 20, 90),
      clubEntry('mb2', 7, 14, 100),
      clubEntry('mb1', 7, 14, 100),
    ]);
    store.refreshState();
    fixture.detectChanges();

    // Same wins, goal-average and points: the place is shared.
    expect(fixture.componentInstance.statTiles().find((t) => t.key === 'club-rank')?.value).toBe(
      '2/3',
    );
  });
});

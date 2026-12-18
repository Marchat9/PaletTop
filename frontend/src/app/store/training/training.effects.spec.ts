import { TestBed } from '@angular/core/testing';
import { provideMockActions } from '@ngrx/effects/testing';
import { Action } from '@ngrx/store';
import { MockStore, provideMockStore } from '@ngrx/store/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, ReplaySubject, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrainingService } from 'src/app/services/training.service';
import { TrainingStatsService } from 'src/app/services/training-stats.service';
import {
  addNotification,
  removeLocalStorageData,
  setLocalStorageData,
} from 'src/app/store/app-config/app-config.actions';
import {
  STORAGE_TRAINING_CLUB_CODE_KEY,
  STORAGE_TRAINING_MEMBER_CODE_KEY,
} from 'src/app/store/app-config/app-config.effects';
import { TrainingEffects } from './training.effects';
import {
  TrainingClubRankingDto,
  TrainingClubViewDto,
  TrainingCurrentMatchDto,
  TrainingMatchDto,
  TrainingMemberStatsDto,
  TrainingRoundDto,
  TrainingSessionAdminDto,
  TrainingSessionPublicDto,
  TrainingSessionStatus,
} from './training.models';
import {
  loadClubMemberStats,
  loadClubMemberRanking,
  loadClubRanking,
  loadClubRankingFailure,
  loadClubRankingSuccess,
  loadMemberStats,
  loadMemberStatsFailure,
  loadMemberStatsSuccess,
  loadOwnStats,
  loadOwnStatsUnavailable,
  manageSeasonFailure,
  manageSeasonSuccess,
  createSeason,
  setSessionCountsInStats,
  setSessionCountsInStatsFailure,
  setSessionCountsInStatsSuccess,
} from './training.stats.actions';
import {
  updateTrainingScore,
  updateTrainingScoreConflict,
  updateTrainingScoreSuccess,
  validateTrainingMatch,
  validateTrainingMatchConflict,
  validateTrainingMatchSuccess,
} from './training.match.actions';
import {
  forgetTrainingClubAccess,
  loadMoreTrainingClubSessions,
  loadMoreTrainingClubSessionsFailure,
  loadMoreTrainingClubSessionsSuccess,
  loadTrainingClubView,
  loadTrainingClubViewFailure,
  loadTrainingClubViewSuccess,
  loadTrainingParticipantCurrentMatch,
  loadTrainingParticipantHistory,
} from './training.actions';
import { closeTrainingSessionFailure, loadTrainingLeaderboard } from './training.session.actions';
import { loadTrainingRounds } from './training.round.actions';
import {
  regenerateTrainingMemberCode,
  regenerateTrainingMemberCodeFailure,
  regenerateTrainingMemberCodeSuccess,
} from './training.admin.actions';
import {
  selectClubRanking,
  selectCurrentTrainingAdminInformations,
  selectOwnStatsSeasonId,
  selectCurrentTrainingParticipantInformations,
  selectSavedTrainingClubAccess,
  selectCurrentTrainingSessionData,
  selectTrainingClubView,
  selectTrainingParticipantCurrentMatch,
  selectTrainingRounds,
} from './training.selectors';

describe('TrainingEffects', () => {
  describe('player validation', () => {
    function setupValidation(validateMatch: () => unknown) {
      const actions$ = new ReplaySubject<Action>(1);
      const trainingService = { validateMatch: vi.fn(validateMatch) };
      const current = {
        participant: { id: 'p1', name: 'Jean' },
        match: { id: 'm1', scoreA: 13, scoreB: 9 },
      } as unknown as TrainingCurrentMatchDto;
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => actions$),
          provideMockStore({
            selectors: [{ selector: selectTrainingParticipantCurrentMatch, value: current }],
          }),
          { provide: TrainingService, useValue: trainingService },
          { provide: TrainingStatsService, useValue: {} },
        ],
      });
      const emitted: Action[] = [];
      TestBed.inject(TrainingEffects).validateTrainingMatch$.subscribe((action) =>
        emitted.push(action),
      );
      actions$.next(
        validateTrainingMatch({
          sessionCode: '123456',
          matchId: 'm1',
          participantCode: '1111',
          opponentParticipantCode: '2222',
        }),
      );
      return { trainingService, emitted };
    }

    it('sends the validation with the score shown to the player', () => {
      const match = { id: 'm1' } as TrainingMatchDto;
      const { trainingService, emitted } = setupValidation(() => of(match));

      expect(trainingService.validateMatch).toHaveBeenCalledWith('123456', 'm1', '1111', '2222', {
        scoreA: 13,
        scoreB: 9,
      });
      expect(emitted).toEqual([validateTrainingMatchSuccess({ match })]);
    });

    it('reloads the match instead of validating a score that changed meanwhile', () => {
      const { emitted } = setupValidation(() =>
        throwError(() => new HttpErrorResponse({ status: 409 })),
      );

      expect(emitted.map((action) => action.type)).toEqual([
        validateTrainingMatchConflict.type,
        loadTrainingParticipantCurrentMatch.type,
        '[App Config] Add Notification',
      ]);
    });
  });

  describe('member code regeneration', () => {
    function setupRegeneration(regenerateMemberCode: () => unknown) {
      const actions$ = new ReplaySubject<Action>(1);
      const trainingService = { regenerateMemberCode: vi.fn(regenerateMemberCode) };
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => actions$),
          provideMockStore({
            selectors: [
              {
                selector: selectCurrentTrainingAdminInformations,
                value: { code: 'CLUB-1', password: 'secret' },
              },
            ],
          }),
          { provide: TrainingService, useValue: trainingService },
          { provide: TrainingStatsService, useValue: {} },
        ],
      });
      const emitted: Action[] = [];
      TestBed.inject(TrainingEffects).regenerateTrainingMemberCode$.subscribe((action) =>
        emitted.push(action),
      );
      actions$.next(regenerateTrainingMemberCode({ code: 'CLUB-1', memberId: 'm1' }));
      return { trainingService, emitted };
    }

    it('sends the admin password and stores the returned member', () => {
      const member = { id: 'm1', name: 'Jean', code: '4242' };
      const { trainingService, emitted } = setupRegeneration(() => of(member));

      expect(trainingService.regenerateMemberCode).toHaveBeenCalledWith('CLUB-1', 'm1', 'secret');
      expect(emitted).toEqual([regenerateTrainingMemberCodeSuccess({ member })]);
    });

    it('turns an API refusal into a failure carrying its message', () => {
      const { emitted } = setupRegeneration(() =>
        throwError(
          () =>
            new HttpErrorResponse({
              status: 404,
              error: { statusCode: 404, message: 'Membre introuvable pour cet entraînement.' },
            }),
        ),
      );

      expect(emitted).toEqual([
        regenerateTrainingMemberCodeFailure({ error: 'Membre introuvable pour cet entraînement.' }),
      ]);
    });
  });

  describe('closing failure', () => {
    function closeFailure(matchStatus: string) {
      const actions$ = new ReplaySubject<Action>(1);
      const rounds = [
        {
          id: 'r1',
          roundNumber: 1,
          status: 'OPEN',
          matches: [{ isBye: false, status: matchStatus }],
        },
      ] as unknown as TrainingRoundDto[];
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => actions$),
          provideMockStore({ selectors: [{ selector: selectTrainingRounds, value: rounds }] }),
          { provide: TrainingService, useValue: {} },
          { provide: TrainingStatsService, useValue: {} },
        ],
      });
      const emitted: Action[] = [];
      TestBed.inject(TrainingEffects).closeSessionErrors$.subscribe((action) =>
        emitted.push(action),
      );
      actions$.next(closeTrainingSessionFailure({ error: 'Erreur réseau' }));
      return emitted;
    }

    it('shows a message when every match is validated (network, server, password)', () => {
      expect(closeFailure('VALIDATED').map((action) => action.type)).toEqual([
        addNotification.type,
      ]);
    });

    it('leaves the refusal for an unvalidated match to the page', () => {
      expect(closeFailure('ONGOING')).toEqual([]);
    });
  });

  describe('score entry against a stale score', () => {
    afterEach(() => vi.useRealTimers());

    function setup(updateScore: () => unknown, beforeSend: (store: MockStore) => void = () => {}) {
      vi.useFakeTimers();
      const actions$ = new ReplaySubject<Action>(1);
      const trainingService = { updateScore: vi.fn(updateScore) };
      const current = {
        participant: { id: 'p1', name: 'Jean' },
        match: { id: 'm1', scoreA: 4, scoreB: 2 },
      } as unknown as TrainingCurrentMatchDto;
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => actions$),
          provideMockStore({
            selectors: [{ selector: selectTrainingParticipantCurrentMatch, value: current }],
          }),
          { provide: TrainingService, useValue: trainingService },
          { provide: TrainingStatsService, useValue: {} },
        ],
      });
      const emitted: Action[] = [];
      TestBed.inject(TrainingEffects).updateTrainingScore$.subscribe((action) =>
        emitted.push(action),
      );
      actions$.next(
        updateTrainingScore({
          sessionCode: '123456',
          matchId: 'm1',
          participantCode: '1111',
          scoreA: 4,
          scoreB: 3,
        }),
      );
      beforeSend(TestBed.inject(MockStore));
      vi.runAllTimers();
      return { trainingService, emitted };
    }

    it('sends the score the entry is based on with the new one', () => {
      const saved = { id: 'm1', scoreA: 4, scoreB: 3 } as TrainingMatchDto;
      const { trainingService, emitted } = setup(() => of(saved));

      expect(trainingService.updateScore).toHaveBeenCalledWith('123456', 'm1', '1111', 4, 3, {
        scoreA: 4,
        scoreB: 2,
      });
      expect(emitted).toEqual([updateTrainingScoreSuccess({ match: saved })]);
    });

    // The opponent's point arrives during the grouping delay: the entry still started from 4-2,
    // so the server must see that base and refuse, instead of erasing that point.
    it('keeps the score of the click as base, even when the opponent scores before sending', () => {
      const { trainingService } = setup(
        () => of({ id: 'm1' } as TrainingMatchDto),
        (store) => {
          store.overrideSelector(selectTrainingParticipantCurrentMatch, {
            participant: { id: 'p1', name: 'Jean' },
            match: { id: 'm1', scoreA: 5, scoreB: 2 },
          } as unknown as TrainingCurrentMatchDto);
          store.refreshState();
        },
      );

      expect(trainingService.updateScore).toHaveBeenCalledWith('123456', 'm1', '1111', 4, 3, {
        scoreA: 4,
        scoreB: 2,
      });
    });

    it('reloads the match and warns the player when the score changed meanwhile', () => {
      const { emitted } = setup(() => throwError(() => new HttpErrorResponse({ status: 409 })));

      expect(emitted.map((action) => action.type)).toEqual([
        updateTrainingScoreConflict.type,
        loadTrainingParticipantCurrentMatch.type,
        addNotification.type,
      ]);
      expect(emitted[1]).toEqual(
        loadTrainingParticipantCurrentMatch({ sessionCode: '123456', participantCode: '1111' }),
      );
    });
  });

  describe('training stats', () => {
    function setupStats(statsService: object, trainingService: object = {}) {
      const actions$ = new ReplaySubject<Action>(1);
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => actions$),
          provideMockStore({
            selectors: [
              {
                selector: selectCurrentTrainingAdminInformations,
                value: { code: 'CLUB-1', password: 'secret' },
              },
              { selector: selectOwnStatsSeasonId, value: null },
              { selector: selectClubRanking, value: { seasonId: '2026-09-01' } },
            ],
          }),
          { provide: TrainingService, useValue: trainingService },
          { provide: TrainingStatsService, useValue: statsService },
        ],
      });
      return {
        actions$,
        effects: TestBed.inject(TrainingEffects),
        store: TestBed.inject(MockStore),
      };
    }

    const SEASONS = [
      { id: 'u1', name: 'Hiver', from: '2026-12-01', to: '2027-03-01', manual: true },
      {
        id: '2026-09-01',
        name: 'Saison 2026-2027',
        from: '2026-09-01',
        to: '2027-09-01',
        manual: false,
      },
    ];

    it('manageSeasonSuccess reloads the season the ranking shows when it still exists', () => {
      const { actions$, effects } = setupStats({});
      const emitted: Action[] = [];
      effects.reloadClubRankingAfterSeasonChange$.subscribe((action) => emitted.push(action));

      actions$.next(manageSeasonSuccess({ seasons: SEASONS }));

      expect(emitted).toEqual([loadClubRanking({ seasonId: '2026-09-01' })]);
    });

    it('manageSeasonSuccess falls back to the default season when the shown one is gone', () => {
      const { actions$, effects } = setupStats({});
      const emitted: Action[] = [];
      effects.reloadClubRankingAfterSeasonChange$.subscribe((action) => emitted.push(action));

      actions$.next(manageSeasonSuccess({ seasons: [SEASONS[0]] }));

      expect(emitted).toEqual([loadClubRanking({ seasonId: undefined })]);
    });

    it('setSessionCountsInStats calls the service with the admin password and then succeeds', () => {
      const trainingService = { setSessionCountsInStats: vi.fn(() => of({})) };
      const { actions$, effects } = setupStats({}, trainingService);
      const emitted: Action[] = [];
      effects.setSessionCountsInStats$.subscribe((action) => emitted.push(action));

      actions$.next(setSessionCountsInStats({ sessionCode: '123456', countsInStats: false }));

      expect(trainingService.setSessionCountsInStats).toHaveBeenCalledWith(
        '123456',
        'secret',
        false,
      );
      expect(emitted).toEqual([setSessionCountsInStatsSuccess()]);
    });

    it('setSessionCountsInStats fails with the value to go back to', () => {
      const trainingService = {
        setSessionCountsInStats: vi.fn(() =>
          throwError(
            () =>
              new HttpErrorResponse({
                status: 400,
                error: { statusCode: 400, message: 'Indisponible.' },
              }),
          ),
        ),
      };
      const { actions$, effects } = setupStats({}, trainingService);
      const emitted: Action[] = [];
      effects.setSessionCountsInStats$.subscribe((action) => emitted.push(action));

      actions$.next(setSessionCountsInStats({ sessionCode: '123456', countsInStats: false }));

      expect(emitted).toEqual([
        setSessionCountsInStatsFailure({
          sessionCode: '123456',
          previous: true,
          error: 'Indisponible.',
        }),
      ]);
    });

    it('a successful switch reloads the ranking on the same season', () => {
      const { actions$, effects } = setupStats({});
      const emitted: Action[] = [];
      effects.reloadClubRankingAfterCountsInStatsChange$.subscribe((action) =>
        emitted.push(action),
      );

      actions$.next(setSessionCountsInStatsSuccess());

      expect(emitted).toEqual([loadClubRanking({ seasonId: '2026-09-01' })]);
    });

    it('loadOwnStats calls getOwnStats with the session and participant codes', () => {
      const stats = { memberId: 'member-1', name: 'Jean' } as TrainingMemberStatsDto;
      const statsService = { getOwnStats: vi.fn(() => of(stats)) };
      const { actions$, effects, store } = setupStats(statsService);
      store.overrideSelector(selectOwnStatsSeasonId, 'all');
      const emitted: Action[] = [];
      effects.loadOwnStats$.subscribe((action) => emitted.push(action));

      actions$.next(
        loadOwnStats({ sessionCode: '123456', participantCode: '1111', seasonId: 'all' }),
      );

      expect(statsService.getOwnStats).toHaveBeenCalledWith('123456', '1111', 'all');
      expect(emitted).toEqual([loadMemberStatsSuccess({ stats, live: false })]);
    });

    it('loadOwnStats carries the live refresh to its success', () => {
      const stats = { memberId: 'member-1', name: 'Jean' } as TrainingMemberStatsDto;
      const statsService = { getOwnStats: vi.fn(() => of(stats)) };
      const { actions$, effects } = setupStats(statsService);
      const emitted: Action[] = [];
      effects.loadOwnStats$.subscribe((action) => emitted.push(action));

      actions$.next(loadOwnStats({ sessionCode: '123456', participantCode: '1111', live: true }));

      expect(emitted).toEqual([loadMemberStatsSuccess({ stats, live: true })]);
    });

    describe('a silent and a live own stats load in flight together', () => {
      const codes = { sessionCode: '123456', participantCode: '1111' };
      const before = { memberId: 'member-1', name: 'Avant' } as TrainingMemberStatsDto;
      const after = { memberId: 'member-1', name: 'Après' } as TrainingMemberStatsDto;

      /** Each request answers when its subject emits: the test picks the order. */
      function setupInFlight() {
        const answers: Subject<TrainingMemberStatsDto>[] = [];
        const statsService = {
          getOwnStats: vi.fn(() => {
            const answer = new Subject<TrainingMemberStatsDto>();
            answers.push(answer);
            return answer;
          }),
        };
        const { actions$, effects } = setupStats(statsService);
        const emitted: Action[] = [];
        effects.loadOwnStats$.subscribe((action) => emitted.push(action));
        const answer = (index: number, stats: TrainingMemberStatsDto) => {
          answers[index].next(stats);
          answers[index].complete();
        };
        return { actions$, emitted, answer };
      }

      it('a resync during a live load does not lose the live answer', () => {
        const { actions$, emitted, answer } = setupInFlight();

        actions$.next(loadOwnStats({ ...codes, live: true, refresh: true }));
        actions$.next(loadOwnStats({ ...codes, refresh: true }));
        answer(0, after);
        answer(1, after);

        expect(emitted).toEqual([
          loadMemberStatsSuccess({ stats: after, live: true }),
          loadMemberStatsSuccess({ stats: after, live: false }),
        ]);
      });

      it('a live load after a resync answers after the silent one, which syncs first', () => {
        const { actions$, emitted, answer } = setupInFlight();

        actions$.next(loadOwnStats({ ...codes, refresh: true }));
        actions$.next(loadOwnStats({ ...codes, live: true, refresh: true }));
        answer(0, before);
        answer(1, after);

        expect(emitted).toEqual([
          loadMemberStatsSuccess({ stats: before, live: false }),
          loadMemberStatsSuccess({ stats: after, live: true }),
        ]);
      });
    });

    describe('the player picks a season, then another one before the first answers', () => {
      const codes = { sessionCode: '123456', participantCode: '1111' };
      const seasonA = { memberId: 'member-1', name: 'Saison A' } as TrainingMemberStatsDto;
      const seasonB = { memberId: 'member-1', name: 'Saison B' } as TrainingMemberStatsDto;

      /** Each request answers (or fails) when its subject does: the test picks the order. */
      function setupPicks() {
        const answers: Subject<TrainingMemberStatsDto>[] = [];
        const statsService = {
          getOwnStats: vi.fn(() => {
            const answer = new Subject<TrainingMemberStatsDto>();
            answers.push(answer);
            return answer;
          }),
        };
        const { actions$, effects, store } = setupStats(statsService);
        const emitted: Action[] = [];
        effects.loadOwnStats$.subscribe((action) => emitted.push(action));
        // The reducer remembers the last pick as soon as it is dispatched.
        actions$.next(loadOwnStats({ ...codes, seasonId: 'A' }));
        actions$.next(loadOwnStats({ ...codes, seasonId: 'B' }));
        store.overrideSelector(selectOwnStatsSeasonId, 'B');
        store.refreshState();
        return { answers, emitted };
      }

      it('drops the answer of the abandoned season and keeps the last one', () => {
        const { answers, emitted } = setupPicks();

        answers[0].next(seasonA);
        answers[0].complete();

        expect(emitted).toEqual([]);

        answers[1].next(seasonB);
        answers[1].complete();

        expect(emitted).toEqual([loadMemberStatsSuccess({ stats: seasonB, live: false })]);
      });

      it('does not report the failure of the abandoned season', () => {
        const { answers, emitted } = setupPicks();

        answers[0].error(new HttpErrorResponse({ status: 500, error: { message: 'Panne' } }));
        answers[1].next(seasonB);
        answers[1].complete();

        expect(emitted).toEqual([loadMemberStatsSuccess({ stats: seasonB, live: false })]);
      });

      it('still reports the failure of the last season picked', () => {
        const { answers, emitted } = setupPicks();

        answers[0].next(seasonA);
        answers[0].complete();
        answers[1].error(new HttpErrorResponse({ status: 500, error: { message: 'Panne' } }));

        expect(emitted).toEqual([
          loadMemberStatsFailure({ error: expect.any(String), status: 500 }),
        ]);
      });
    });

    it('loadMemberStats failure carries the HTTP status (a season the server refuses)', () => {
      const statsService = {
        getMemberStats: vi.fn(() =>
          throwError(
            () => new HttpErrorResponse({ status: 400, error: { message: 'Saison introuvable.' } }),
          ),
        ),
      };
      const { actions$, effects } = setupStats(statsService);
      const emitted: Action[] = [];
      effects.loadMemberStats$.subscribe((action) => emitted.push(action));

      actions$.next(loadMemberStats({ memberId: 'M1', seasonId: '1999-09-01' }));

      expect(emitted).toEqual([loadMemberStatsFailure({ error: expect.any(String), status: 400 })]);
    });

    it('loadOwnStats ends quietly when the participant has no stats (a guest)', () => {
      const statsService = {
        getOwnStats: vi.fn(() =>
          throwError(() => new HttpErrorResponse({ status: 404, error: { message: 'Invité' } })),
        ),
      };
      const { actions$, effects } = setupStats(statsService);
      const emitted: Action[] = [];
      effects.loadOwnStats$.subscribe((action) => emitted.push(action));

      actions$.next(loadOwnStats({ sessionCode: '123456', participantCode: '1111' }));

      expect(emitted).toEqual([loadOwnStatsUnavailable()]);
    });

    it('loads the club ranking with the admin code and password', () => {
      const ranking = {
        seasons: [],
        seasonId: 'all',
        sessionCount: 0,
        lastSessionDate: null,
        entries: [],
      };
      const statsService = { getClubRanking: vi.fn(() => of(ranking)) };
      const { actions$, effects } = setupStats(statsService);
      const emitted: Action[] = [];
      effects.loadClubRanking$.subscribe((action) => emitted.push(action));

      actions$.next(loadClubRanking({ seasonId: 'all' }));

      expect(statsService.getClubRanking).toHaveBeenCalledWith('CLUB-1', 'secret', 'all');
      expect(emitted).toEqual([loadClubRankingSuccess({ ranking })]);
    });

    it('turns a season refusal into a failure carrying the server message', () => {
      const statsService = {
        createSeason: vi.fn(() =>
          throwError(
            () =>
              new HttpErrorResponse({
                status: 400,
                error: {
                  statusCode: 400,
                  message: 'La fin de la saison ne peut pas précéder son début.',
                },
              }),
          ),
        ),
      };
      const { actions$, effects } = setupStats(statsService);
      const emitted: Action[] = [];
      effects.createSeason$.subscribe((action) => emitted.push(action));
      const input = { name: 'Hiver', startsOn: '2026-12-20', endsOn: '2026-12-15' };

      actions$.next(createSeason({ input }));

      expect(statsService.createSeason).toHaveBeenCalledWith('CLUB-1', 'secret', input);
      expect(emitted).toEqual([
        manageSeasonFailure({ error: 'La fin de la saison ne peut pas précéder son début.' }),
      ]);
    });

    it('leaves the season refusal to the season popup, without a toast', () => {
      const { actions$, effects } = setupStats({});
      const emitted: Action[] = [];
      effects.trainingActionErrors$.subscribe((action) => emitted.push(action));

      actions$.next(manageSeasonFailure({ error: 'Une saison commence déjà à cette date.' }));
      actions$.next(loadClubRankingFailure({ error: 'Classement indisponible.' }));

      expect(emitted).toHaveLength(1);
      expect(emitted[0].type).toBe(addNotification.type);
      expect(JSON.stringify(emitted[0])).toContain('Classement indisponible.');
    });
  });

  // A super-admin closes, cancels or restores a session from outside: only the session is
  // broadcast, while the server also changed its rounds and matches.
  describe('session status change', () => {
    function adminSession(code: string, status: TrainingSessionStatus): TrainingSessionAdminDto {
      return {
        code,
        status,
        trainingCode: 'CLUB-1',
        participants: [],
      } as unknown as TrainingSessionAdminDto;
    }

    function publicSession(code: string, status: TrainingSessionStatus): TrainingSessionPublicDto {
      return { code, status, participants: [] } as unknown as TrainingSessionPublicDto;
    }

    function setup(initial: TrainingSessionAdminDto | TrainingSessionPublicDto) {
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => new ReplaySubject<Action>(1)),
          provideMockStore({
            selectors: [
              { selector: selectCurrentTrainingSessionData, value: initial },
              {
                selector: selectCurrentTrainingParticipantInformations,
                value: { sessionCode: '123456', participantCode: '1111' },
              },
            ],
          }),
          { provide: TrainingService, useValue: {} },
        ],
      });
      const store = TestBed.inject(MockStore);
      const emitted: Action[] = [];
      TestBed.inject(TrainingEffects).reloadAfterSessionStatusChange$.subscribe((action) =>
        emitted.push(action),
      );
      const update = (session: TrainingSessionAdminDto | TrainingSessionPublicDto) => {
        store.overrideSelector(selectCurrentTrainingSessionData, session);
        store.refreshState();
      };
      return { emitted, update };
    }

    it('reloads the rounds and the leaderboard when the session on screen changes status', () => {
      const { emitted, update } = setup(adminSession('123456', 'OPEN'));

      update(adminSession('123456', 'CANCELLED'));

      expect(emitted).toEqual([
        loadTrainingRounds({ sessionCode: '123456' }),
        loadTrainingLeaderboard({ sessionCode: '123456' }),
      ]);
    });

    it("also reloads the player's match and history on the player view", () => {
      const { emitted, update } = setup(publicSession('123456', 'CLOSED'));

      update(publicSession('123456', 'OPEN'));

      expect(emitted).toEqual([
        loadTrainingRounds({ sessionCode: '123456' }),
        loadTrainingLeaderboard({ sessionCode: '123456' }),
        loadTrainingParticipantCurrentMatch({ sessionCode: '123456', participantCode: '1111' }),
        loadTrainingParticipantHistory({ sessionCode: '123456', participantCode: '1111' }),
      ]);
    });

    it('reloads nothing on an update that keeps the status, or on another session', () => {
      const { emitted, update } = setup(adminSession('123456', 'OPEN'));

      update(adminSession('123456', 'OPEN'));
      update(adminSession('654321', 'CLOSED'));

      expect(emitted).toEqual([]);
    });
  });

  describe('club view', () => {
    const view = { clubName: 'Palet Lyon', sessions: [] } as unknown as TrainingClubViewDto;

    function setupClubView(
      getClubView: () => unknown,
      saved: { clubCode: string; memberCode: string } | null = null,
    ) {
      const actions$ = new ReplaySubject<Action>(1);
      const trainingService = { getClubView: vi.fn(getClubView) };
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => actions$),
          provideMockStore({
            selectors: [{ selector: selectSavedTrainingClubAccess, value: saved }],
          }),
          { provide: TrainingService, useValue: trainingService },
          { provide: TrainingStatsService, useValue: {} },
        ],
      });
      const emitted: Action[] = [];
      TestBed.inject(TrainingEffects).loadTrainingClubView$.subscribe((action) =>
        emitted.push(action),
      );
      actions$.next(loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '6195' }));
      return { trainingService, emitted };
    }

    it('keeps the codes on success', () => {
      const { trainingService, emitted } = setupClubView(() => of(view));

      expect(trainingService.getClubView).toHaveBeenCalledWith('PALET-LYON', '6195', {
        sessionCode: undefined,
      });
      expect(emitted).toEqual([
        loadTrainingClubViewSuccess({
          clubCode: 'PALET-LYON',
          memberCode: '6195',
          view,
          loadedAt: expect.any(Number),
        }),
        setLocalStorageData({ key: STORAGE_TRAINING_CLUB_CODE_KEY, value: 'PALET-LYON' }),
        setLocalStorageData({ key: STORAGE_TRAINING_MEMBER_CODE_KEY, value: '6195' }),
      ]);
    });

    it('forgets the saved codes when the server refuses them', () => {
      const { emitted } = setupClubView(
        () => throwError(() => new HttpErrorResponse({ status: 404 })),
        { clubCode: 'PALET-LYON', memberCode: '6195' },
      );

      expect(emitted.map((action) => action.type)).toEqual([
        loadTrainingClubViewFailure.type,
        forgetTrainingClubAccess.type,
        removeLocalStorageData.type,
        removeLocalStorageData.type,
      ]);
      expect(emitted.slice(2)).toEqual([
        removeLocalStorageData({ key: STORAGE_TRAINING_CLUB_CODE_KEY }),
        removeLocalStorageData({ key: STORAGE_TRAINING_MEMBER_CODE_KEY }),
      ]);
    });

    it('keeps other codes when the refusal is for a typo', () => {
      const { emitted } = setupClubView(
        () => throwError(() => new HttpErrorResponse({ status: 404 })),
        { clubCode: 'OTHER', memberCode: '1111' },
      );

      expect(emitted.map((action) => action.type)).toEqual([loadTrainingClubViewFailure.type]);
    });

    it('only reports a network failure', () => {
      const { emitted } = setupClubView(
        () => throwError(() => new HttpErrorResponse({ status: 500 })),
        { clubCode: 'PALET-LYON', memberCode: '6195' },
      );

      expect(emitted.map((action) => action.type)).toEqual([loadTrainingClubViewFailure.type]);
    });

    it('tells a refusal of the codes (404) from any other failure', () => {
      const refused = setupClubView(() => throwError(() => new HttpErrorResponse({ status: 404 })))
        .emitted[0];
      TestBed.resetTestingModule();
      const throttled = setupClubView(() =>
        throwError(() => new HttpErrorResponse({ status: 429 })),
      ).emitted[0];

      expect(refused).toEqual(expect.objectContaining({ status: 404 }));
      expect(throttled).toEqual(expect.objectContaining({ status: 429 }));
    });
  });

  describe('club view next page', () => {
    function setupMore(loaded: TrainingClubViewDto | null, getClubView: () => unknown) {
      const actions$ = new ReplaySubject<Action>(1);
      const trainingService = { getClubView: vi.fn(getClubView) };
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => actions$),
          provideMockStore({ selectors: [{ selector: selectTrainingClubView, value: loaded }] }),
          { provide: TrainingService, useValue: trainingService },
          { provide: TrainingStatsService, useValue: {} },
        ],
      });
      const emitted: Action[] = [];
      TestBed.inject(TrainingEffects).loadMoreTrainingClubSessions$.subscribe((action) =>
        emitted.push(action),
      );
      actions$.next(loadMoreTrainingClubSessions({ clubCode: 'PALET-LYON', memberCode: '6195' }));
      return { trainingService, emitted };
    }

    const sessionOf = (code: string, status: TrainingSessionStatus) =>
      ({ code, status }) as TrainingClubViewDto['sessions'][number];

    it('asks for the page after the past sessions already loaded, open ones excluded', () => {
      const loaded = {
        sessions: [sessionOf('O1', 'OPEN'), sessionOf('P1', 'CLOSED'), sessionOf('P2', 'CLOSED')],
      } as TrainingClubViewDto;
      const next = { sessions: [], pastTotal: 12 } as unknown as TrainingClubViewDto;
      const { trainingService, emitted } = setupMore(loaded, () => of(next));

      expect(trainingService.getClubView).toHaveBeenCalledWith('PALET-LYON', '6195', {
        pastOffset: 2,
      });
      expect(emitted).toEqual([
        loadMoreTrainingClubSessionsSuccess({
          clubCode: 'PALET-LYON',
          memberCode: '6195',
          view: next,
        }),
      ]);
    });

    it('reports a failure without touching the list', () => {
      const { emitted } = setupMore({ sessions: [] } as unknown as TrainingClubViewDto, () =>
        throwError(() => new HttpErrorResponse({ status: 500 })),
      );

      expect(emitted.map((action) => action.type)).toEqual([
        loadMoreTrainingClubSessionsFailure.type,
      ]);
    });
  });

  describe('club member statistics', () => {
    it('loadClubMemberStats reads the stats from the club and member codes', () => {
      const stats = { memberId: 'm1', name: 'Jean' } as TrainingMemberStatsDto;
      const statsService = { getClubMemberStats: vi.fn(() => of(stats)) };
      const actions$ = new ReplaySubject<Action>(1);
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => actions$),
          provideMockStore({ selectors: [{ selector: selectOwnStatsSeasonId, value: 'all' }] }),
          { provide: TrainingService, useValue: {} },
          { provide: TrainingStatsService, useValue: statsService },
        ],
      });
      const emitted: Action[] = [];
      TestBed.inject(TrainingEffects).loadClubMemberStats$.subscribe((action) =>
        emitted.push(action),
      );

      actions$.next(
        loadClubMemberStats({ clubCode: 'PALET-LYON', memberCode: '6195', seasonId: 'all' }),
      );

      expect(statsService.getClubMemberStats).toHaveBeenCalledWith('PALET-LYON', '6195', 'all');
      expect(emitted).toEqual([loadMemberStatsSuccess({ stats, live: false })]);
    });
  });

  describe('club member ranking', () => {
    function setupRanking(getClubMemberRanking: () => unknown) {
      const statsService = { getClubMemberRanking: vi.fn(getClubMemberRanking) };
      const actions$ = new ReplaySubject<Action>(1);
      TestBed.configureTestingModule({
        providers: [
          TrainingEffects,
          provideMockActions(() => actions$),
          provideMockStore(),
          { provide: TrainingService, useValue: {} },
          { provide: TrainingStatsService, useValue: statsService },
        ],
      });
      const emitted: Action[] = [];
      TestBed.inject(TrainingEffects).loadClubMemberRanking$.subscribe((action) =>
        emitted.push(action),
      );
      actions$.next(
        loadClubMemberRanking({ clubCode: 'PALET-LYON', memberCode: '6195', seasonId: 'all' }),
      );
      return { statsService, emitted };
    }

    it('reads the ranking from the codes of the player', () => {
      const ranking = { seasonId: 'all', entries: [] } as unknown as TrainingClubRankingDto;
      const { statsService, emitted } = setupRanking(() => of(ranking));

      expect(statsService.getClubMemberRanking).toHaveBeenCalledWith('PALET-LYON', '6195', 'all');
      expect(emitted).toEqual([loadClubRankingSuccess({ ranking })]);
    });

    it('reports a failure', () => {
      const { emitted } = setupRanking(() =>
        throwError(() => new HttpErrorResponse({ status: 500 })),
      );

      expect(emitted.map((action) => action.type)).toEqual([loadClubRankingFailure.type]);
    });
  });
});

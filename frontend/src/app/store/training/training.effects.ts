import { HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Actions, createEffect, ofType } from '@ngrx/effects';
import { Action, Store } from '@ngrx/store';
import {
  catchError,
  concatMap,
  debounceTime,
  filter,
  map,
  Observable,
  of,
  finalize,
  pairwise,
  switchMap,
  take,
  tap,
  withLatestFrom,
} from 'rxjs';
import { Nullable } from 'src/app/models/nullable.model';
import {
  loadedPastSessionCount,
  TrainingMemberStatsDto,
  TrainingRoundDto,
  TrainingSessionAdminDto,
  TrainingSessionPublicDto,
} from './training.models';
import { TrainingService } from 'src/app/services/training.service';
import { TrainingStatsService } from 'src/app/services/training-stats.service';
import { convertErrorToString } from 'src/app/utils/api-call.utils';
import { withTimeoutAndOneRetry } from 'src/app/utils/reload-retry.util';
import {
  expectedScoreOf,
  isStaleScoreError,
  ScoreEntryBase,
  STALE_VALIDATION_MESSAGE,
  staleScoreNotification,
} from 'src/app/utils/stale-score.util';
import {
  addNotification,
  removeLocalStorageData,
  setLocalStorageData,
} from '../app-config/app-config.actions';
import {
  STORAGE_TRAINING_CODE_KEY,
  STORAGE_TRAINING_PASSWORD_KEY,
  STORAGE_TRAINING_CLUB_CODE_KEY,
  STORAGE_TRAINING_MEMBER_CODE_KEY,
} from '../app-config/app-config.effects';
import {
  createTraining,
  createTrainingFailure,
  createTrainingSuccess,
  disconnectTrainingAdministrator,
  forgetTrainingClubAccess,
  forgetTrainingParticipantCodes,
  loadMoreTrainingClubSessions,
  loadMoreTrainingClubSessionsFailure,
  loadMoreTrainingClubSessionsSuccess,
  loadTrainingClubView,
  loadTrainingClubViewFailure,
  loadTrainingClubViewSuccess,
  loadTrainingParticipantCurrentMatch,
  loadTrainingParticipantCurrentMatchFailure,
  loadTrainingParticipantCurrentMatchSuccess,
  loadTrainingParticipantHistory,
  loadTrainingParticipantHistoryFailure,
  loadTrainingParticipantHistorySuccess,
  resetTraining,
} from './training.actions';
import {
  addTrainingMember,
  addTrainingMemberFailure,
  addTrainingMemberSuccess,
  connectTrainingAdministrator,
  connectTrainingAdministratorFailure,
  connectTrainingAdministratorSuccess,
  regenerateTrainingMemberCode,
  regenerateTrainingMemberCodeFailure,
  regenerateTrainingMemberCodeSuccess,
  removeTrainingMember,
  removeTrainingMemberFailure,
  removeTrainingMemberSuccess,
  renameTrainingMember,
  renameTrainingMemberFailure,
  renameTrainingMemberSuccess,
  setTrainingAdminMember,
  setTrainingAdminMemberFailure,
  setTrainingAdminMemberSuccess,
  updateTrainingAdministratorInformations,
  updateTrainingAdministratorInformationsFailure,
  updateTrainingAdministratorInformationsSuccess,
} from './training.admin.actions';
import {
  checkinTrainingParticipant,
  checkinTrainingParticipantFailure,
  checkinTrainingParticipantSuccess,
  closeTrainingSession,
  closeTrainingSessionFailure,
  closeTrainingSessionSuccess,
  connectTrainingSessionAdministrator,
  connectTrainingSessionAdministratorFailure,
  connectTrainingSessionAdministratorSuccess,
  createTrainingSession,
  createTrainingSessionFailure,
  createTrainingSessionSuccess,
  loadTrainingClubLeaderboard,
  loadTrainingClubLeaderboardFailure,
  loadTrainingClubLeaderboardSuccess,
  refreshTrainingClubLeaderboard,
  loadTrainingLeaderboard,
  loadTrainingLeaderboardFailure,
  loadTrainingLeaderboardSuccess,
  loadTrainingSessionPublic,
  loadTrainingSessionPublicFailure,
  loadTrainingSessionPublicSuccess,
  loadTrainingSessionSettings,
  loadTrainingSessionSettingsFailure,
  loadTrainingSessionSettingsSuccess,
  loadTrainingSessions,
  loadTrainingSessionsFailure,
  loadTrainingSessionsSuccess,
  removeTrainingParticipant,
  removeTrainingParticipantFailure,
  removeTrainingParticipantSuccess,
} from './training.session.actions';
import {
  createTrainingTeam,
  createTrainingTeamFailure,
  createTrainingTeamSuccess,
  dissolveTrainingTeam,
  dissolveTrainingTeamFailure,
  dissolveTrainingTeamSuccess,
} from './training.team.actions';
import {
  cancelTrainingRound,
  cancelTrainingRoundFailure,
  cancelTrainingRoundSuccess,
  generateTrainingRound,
  generateTrainingRoundFailure,
  generateTrainingRoundSuccess,
  loadTrainingRound,
  loadTrainingRoundFailure,
  loadTrainingRoundSuccess,
  loadTrainingRounds,
  loadTrainingRoundsFailure,
  loadTrainingRoundsSuccess,
} from './training.round.actions';
import {
  adminUpdateTrainingScore,
  adminUpdateTrainingScoreFailure,
  adminUpdateTrainingScoreSuccess,
  startTrainingMatch,
  startTrainingMatchFailure,
  startTrainingMatchSuccess,
  updateTrainingScore,
  updateTrainingScoreConflict,
  updateTrainingScoreFailure,
  updateTrainingScoreSuccess,
  validateTrainingMatch,
  validateTrainingMatchConflict,
  validateTrainingMatchFailure,
  validateTrainingMatchSuccess,
} from './training.match.actions';
import {
  loadClubMemberRanking,
  loadClubRanking,
  loadClubRankingFailure,
  loadClubRankingSuccess,
  loadMemberStats,
  loadMemberStatsFailure,
  loadMemberStatsSuccess,
  loadClubMemberStats,
  loadOwnStats,
  loadOwnStatsUnavailable,
  manageSeasonFailure,
  manageSeasonSuccess,
  createSeason,
  deleteSeason,
  setSessionCountsInStats,
  setSessionCountsInStatsFailure,
  setSessionCountsInStatsSuccess,
  updateSeason,
} from './training.stats.actions';
import {
  selectClubRanking,
  selectCurrentTrainingAdminInformations,
  selectCurrentTrainingParticipantInformations,
  selectOwnStatsSeasonId,
  selectSavedTrainingClubAccess,
  selectCurrentTrainingSessionData,
  selectTrainingClubView,
  selectTrainingParticipantCurrentMatch,
  selectTrainingRounds,
} from './training.selectors';
import { ALL_SEASONS_ID } from 'src/app/utils/training-season.util';
import { newId } from 'src/app/utils/unique-id.util';
import { environment } from '@environment';

@Injectable()
export class TrainingEffects {
  private readonly actions$ = inject(Actions);
  private readonly store = inject(Store);
  private readonly trainingService = inject(TrainingService);
  private readonly trainingStatsService = inject(TrainingStatsService);
  private readonly scoreEntryBase = new ScoreEntryBase();

  // ---------------- Session status change ----------------

  // A super-admin closes, cancels or restores a session from outside, and only the session is
  // broadcast: the server has meanwhile deleted the unplayed matches, validated the ended ones or
  // reopened the last round. Whenever the session on screen changes status, what depends on it is
  // reloaded rather than left stale. The player's own match and history only exist on the player
  // view (a public session, without the admin's `trainingCode`).
  reloadAfterSessionStatusChange$ = createEffect(() =>
    this.store.select(selectCurrentTrainingSessionData).pipe(
      pairwise(),
      map(([previous, current]) =>
        previous && current?.code === previous.code && current.status !== previous.status
          ? current
          : null,
      ),
      filter((session): session is TrainingSessionAdminDto | TrainingSessionPublicDto => !!session),
      withLatestFrom(this.store.select(selectCurrentTrainingParticipantInformations)),
      switchMap(([session, participant]) => {
        const sessionCode = session.code;
        const actions: Action[] = [
          loadTrainingRounds({ sessionCode }),
          loadTrainingLeaderboard({ sessionCode }),
        ];
        if (!('trainingCode' in session) && participant?.sessionCode === sessionCode) {
          const { participantCode } = participant;
          actions.push(
            loadTrainingParticipantCurrentMatch({ sessionCode, participantCode }),
            loadTrainingParticipantHistory({ sessionCode, participantCode }),
          );
        }
        return actions;
      }),
    ),
  );

  // ---------------- Training creation / player join ----------------

  // Reads use `switchMap`: only the latest answer matters, an outdated call can be dropped.
  // Writes use `concatMap`: each one is a separate intent (check in Marie, then Paul) and must
  // reach the server. `switchMap` would abort the first request as soon as the second one starts.
  // The exception is `updateTrainingScore$`: the player taps + repeatedly and only the last score
  // counts, so cancelling the previous call is exactly what we want there.
  createTraining$ = createEffect(() =>
    this.actions$.pipe(
      ofType(createTraining),
      concatMap(({ code, name, description, adminPassword }) =>
        this.trainingService.createTraining(code, name, description, adminPassword).pipe(
          switchMap((training) =>
            of(
              createTrainingSuccess({ training, password: adminPassword }),
              setLocalStorageData({ key: STORAGE_TRAINING_CODE_KEY, value: training.code }),
              setLocalStorageData({ key: STORAGE_TRAINING_PASSWORD_KEY, value: adminPassword }),
            ),
          ),
          catchError((error) => of(createTrainingFailure({ error: convertErrorToString(error) }))),
        ),
      ),
    ),
  );

  loadTrainingParticipantCurrentMatch$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTrainingParticipantCurrentMatch),
      withLatestFrom(this.store.select(selectCurrentTrainingParticipantInformations)),
      switchMap(([{ sessionCode, participantCode }, savedCodes]) =>
        this.trainingService.getCurrentMatch(sessionCode, participantCode).pipe(
          withTimeoutAndOneRetry(),
          switchMap((currentMatch) =>
            of(
              loadTrainingParticipantCurrentMatchSuccess({
                sessionCode,
                participantCode,
                currentMatch,
              }),
            ),
          ),
          catchError((error) => {
            const failureAction = loadTrainingParticipantCurrentMatchFailure({
              error: convertErrorToString(error),
            });
            // Only a refusal of the saved codes themselves forgets them: a typo in other codes or a
            // network failure leaves them in place.
            const savedCodesRefused =
              error instanceof HttpErrorResponse &&
              error.status === 404 &&
              savedCodes?.sessionCode === sessionCode &&
              savedCodes.participantCode === participantCode;

            return savedCodesRefused
              ? of(failureAction, forgetTrainingParticipantCodes())
              : of(failureAction);
          }),
        ),
      ),
    ),
  );

  loadMoreTrainingClubSessions$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadMoreTrainingClubSessions),
      withLatestFrom(this.store.select(selectTrainingClubView)),
      // The page asked for starts after the past sessions already in memory.
      switchMap(([{ clubCode, memberCode }, loaded]) =>
        this.trainingService
          .getClubView(clubCode, memberCode, {
            pastOffset: loaded ? loadedPastSessionCount(loaded) : 0,
          })
          .pipe(
            withTimeoutAndOneRetry(),
            map((view) => loadMoreTrainingClubSessionsSuccess({ clubCode, memberCode, view })),
            catchError((error) =>
              of(loadMoreTrainingClubSessionsFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  loadTrainingClubView$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTrainingClubView),
      withLatestFrom(this.store.select(selectSavedTrainingClubAccess)),
      switchMap(([{ clubCode, memberCode, sessionCode }, savedAccess]) =>
        this.trainingService.getClubView(clubCode, memberCode, { sessionCode }).pipe(
          withTimeoutAndOneRetry(),
          switchMap((view) =>
            of(
              loadTrainingClubViewSuccess({ clubCode, memberCode, view, loadedAt: Date.now() }),
              setLocalStorageData({ key: STORAGE_TRAINING_CLUB_CODE_KEY, value: clubCode }),
              setLocalStorageData({ key: STORAGE_TRAINING_MEMBER_CODE_KEY, value: memberCode }),
            ),
          ),
          catchError((error) => {
            const failureAction = loadTrainingClubViewFailure({
              error: convertErrorToString(error),
              status: httpStatusOf(error),
            });
            // Only a refusal of the saved codes themselves forgets them: a typo in other codes or a
            // network failure leaves them in place.
            const savedAccessRefused =
              error instanceof HttpErrorResponse &&
              error.status === 404 &&
              savedAccess?.clubCode === clubCode &&
              savedAccess.memberCode === memberCode;

            return savedAccessRefused
              ? of(
                  failureAction,
                  forgetTrainingClubAccess(),
                  removeLocalStorageData({ key: STORAGE_TRAINING_CLUB_CODE_KEY }),
                  removeLocalStorageData({ key: STORAGE_TRAINING_MEMBER_CODE_KEY }),
                )
              : of(failureAction);
          }),
        ),
      ),
    ),
  );

  loadTrainingParticipantHistory$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTrainingParticipantHistory),
      switchMap(({ sessionCode, participantCode }) =>
        this.trainingService.getHistory(sessionCode, participantCode).pipe(
          switchMap((history) => of(loadTrainingParticipantHistorySuccess({ history }))),
          catchError((error) =>
            of(loadTrainingParticipantHistoryFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  // ---------------- Training administrator (roster) ----------------

  connectTrainingAdministrator$ = createEffect(() =>
    this.actions$.pipe(
      ofType(connectTrainingAdministrator),
      switchMap(({ code, password }) =>
        this.trainingService.getAdminTraining(code, password).pipe(
          switchMap((training) =>
            of(
              connectTrainingAdministratorSuccess({ training }),
              setLocalStorageData({ key: STORAGE_TRAINING_CODE_KEY, value: code }),
              setLocalStorageData({ key: STORAGE_TRAINING_PASSWORD_KEY, value: password }),
            ),
          ),
          catchError((error) =>
            of(connectTrainingAdministratorFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  updateTrainingAdministratorInformations$ = createEffect(() =>
    this.actions$.pipe(
      ofType(updateTrainingAdministratorInformations),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ code, name, description }, adminInfo]) =>
        this.trainingService
          .updateTraining(code, adminInfo?.password ?? '', name, description)
          .pipe(
            switchMap((training) =>
              of(updateTrainingAdministratorInformationsSuccess({ training })),
            ),
            catchError((error) =>
              of(
                updateTrainingAdministratorInformationsFailure({
                  error: convertErrorToString(error),
                }),
              ),
            ),
          ),
      ),
    ),
  );

  addTrainingMember$ = createEffect(() =>
    this.actions$.pipe(
      ofType(addTrainingMember),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ code, name }, adminInfo]) =>
        this.trainingService.addMember(code, adminInfo?.password ?? '', name).pipe(
          switchMap((training) => of(addTrainingMemberSuccess({ training }))),
          catchError((error) =>
            of(addTrainingMemberFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  renameTrainingMember$ = createEffect(() =>
    this.actions$.pipe(
      ofType(renameTrainingMember),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ code, memberId, name }, adminInfo]) =>
        this.trainingService.renameMember(code, memberId, adminInfo?.password ?? '', name).pipe(
          switchMap((training) => of(renameTrainingMemberSuccess({ training }))),
          catchError((error) =>
            of(renameTrainingMemberFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  removeTrainingMember$ = createEffect(() =>
    this.actions$.pipe(
      ofType(removeTrainingMember),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ code, memberId }, adminInfo]) =>
        this.trainingService.removeMember(code, memberId, adminInfo?.password ?? '').pipe(
          switchMap((training) => of(removeTrainingMemberSuccess({ training }))),
          catchError((error) =>
            of(removeTrainingMemberFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  // ---------------- Sessions ----------------

  createTrainingSession$ = createEffect(() =>
    this.actions$.pipe(
      ofType(createTrainingSession),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ trainingCode, configuration }, adminInfo]) =>
        this.trainingService
          .createSession(trainingCode, adminInfo?.password ?? '', configuration)
          .pipe(
            switchMap((session) => of(createTrainingSessionSuccess({ session }))),
            catchError((error) =>
              of(createTrainingSessionFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  loadTrainingSessions$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTrainingSessions),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      switchMap(([{ trainingCode }, adminInfo]) =>
        this.trainingService.listSessions(trainingCode, adminInfo?.password ?? '').pipe(
          switchMap((sessions) => of(loadTrainingSessionsSuccess({ sessions }))),
          catchError((error) =>
            of(loadTrainingSessionsFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  loadTrainingSessionPublic$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTrainingSessionPublic),
      switchMap(({ sessionCode }) =>
        this.trainingService.getSessionPublic(sessionCode).pipe(
          switchMap((session) => of(loadTrainingSessionPublicSuccess({ session }))),
          catchError((error) =>
            of(
              loadTrainingSessionPublicFailure({
                error: convertErrorToString(error),
                status: error.status,
              }),
            ),
          ),
        ),
      ),
    ),
  );

  loadTrainingSessionSettings$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTrainingSessionSettings),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      switchMap(([{ sessionCode }, adminInfo]) =>
        this.trainingService.getSessionAdmin(sessionCode, adminInfo?.password ?? '').pipe(
          switchMap((session) => of(loadTrainingSessionSettingsSuccess({ session }))),
          catchError((error) =>
            of(loadTrainingSessionSettingsFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  connectTrainingSessionAdministrator$ = createEffect(() =>
    this.actions$.pipe(
      ofType(connectTrainingSessionAdministrator),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      switchMap(([{ sessionCode }, adminInfo]) =>
        this.trainingService.getSessionAdmin(sessionCode, adminInfo?.password ?? '').pipe(
          switchMap((session) => of(connectTrainingSessionAdministratorSuccess({ session }))),
          catchError((error) =>
            of(connectTrainingSessionAdministratorFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  closeTrainingSession$ = createEffect(() =>
    this.actions$.pipe(
      ofType(closeTrainingSession),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ sessionCode }, adminInfo]) =>
        this.trainingService.closeSession(sessionCode, adminInfo?.password ?? '').pipe(
          switchMap((session) => of(closeTrainingSessionSuccess({ session }))),
          catchError((error) =>
            of(closeTrainingSessionFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  checkinTrainingParticipant$ = createEffect(() =>
    this.actions$.pipe(
      ofType(checkinTrainingParticipant),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ sessionCode, memberId, name }, adminInfo]) =>
        this.trainingService
          .checkinParticipant(sessionCode, adminInfo?.password ?? '', memberId, name)
          .pipe(
            switchMap((session) => of(checkinTrainingParticipantSuccess({ session }))),
            catchError((error) =>
              of(checkinTrainingParticipantFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  removeTrainingParticipant$ = createEffect(() =>
    this.actions$.pipe(
      ofType(removeTrainingParticipant),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ sessionCode, participantId }, adminInfo]) =>
        this.trainingService
          .removeParticipant(sessionCode, participantId, adminInfo?.password ?? '')
          .pipe(
            switchMap((session) => of(removeTrainingParticipantSuccess({ session }))),
            catchError((error) =>
              of(removeTrainingParticipantFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  loadTrainingClubLeaderboard$ = createEffect(() =>
    this.actions$.pipe(
      // A refresh keeps the leaderboard on screen while it is reloaded.
      ofType(loadTrainingClubLeaderboard, refreshTrainingClubLeaderboard),
      switchMap(({ sessionCode }) =>
        this.trainingService.getClubLeaderboard(sessionCode).pipe(
          map((clubLeaderboard) => loadTrainingClubLeaderboardSuccess({ clubLeaderboard })),
          catchError((error) =>
            of(loadTrainingClubLeaderboardFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  loadTrainingLeaderboard$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTrainingLeaderboard),
      switchMap(({ sessionCode }) =>
        this.trainingService.getLeaderboard(sessionCode).pipe(
          switchMap((leaderboard) => of(loadTrainingLeaderboardSuccess({ leaderboard }))),
          catchError((error) =>
            of(loadTrainingLeaderboardFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  // ---------------- Teams ----------------

  createTrainingTeam$ = createEffect(() =>
    this.actions$.pipe(
      ofType(createTrainingTeam),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ sessionCode, participantIds, name }, adminInfo]) =>
        this.trainingService
          .createTeam(sessionCode, adminInfo?.password ?? '', participantIds, name)
          .pipe(
            switchMap((session) => of(createTrainingTeamSuccess({ session }))),
            catchError((error) =>
              of(createTrainingTeamFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  dissolveTrainingTeam$ = createEffect(() =>
    this.actions$.pipe(
      ofType(dissolveTrainingTeam),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ sessionCode, teamId }, adminInfo]) =>
        this.trainingService.dissolveTeam(sessionCode, teamId, adminInfo?.password ?? '').pipe(
          switchMap((session) => of(dissolveTrainingTeamSuccess({ session }))),
          catchError((error) =>
            of(dissolveTrainingTeamFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  // ---------------- Rounds ----------------

  generateTrainingRound$ = createEffect(() =>
    this.actions$.pipe(
      ofType(generateTrainingRound),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ sessionCode }, adminInfo]) =>
        this.trainingService.generateRound(sessionCode, adminInfo?.password ?? '').pipe(
          switchMap((round) => of(generateTrainingRoundSuccess({ round }))),
          catchError((error) =>
            of(generateTrainingRoundFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  cancelTrainingRound$ = createEffect(() =>
    this.actions$.pipe(
      ofType(cancelTrainingRound),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ sessionCode, confirmLoseScores }, adminInfo]) =>
        this.trainingService
          .cancelLastRound(sessionCode, adminInfo?.password ?? '', confirmLoseScores)
          .pipe(
            switchMap(() => of(cancelTrainingRoundSuccess())),
            catchError((error) =>
              of(cancelTrainingRoundFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  loadTrainingRounds$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTrainingRounds),
      switchMap(({ sessionCode }) =>
        this.trainingService.listRounds(sessionCode).pipe(
          switchMap((rounds) => of(loadTrainingRoundsSuccess({ rounds }))),
          catchError((error) =>
            of(loadTrainingRoundsFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  loadTrainingRound$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadTrainingRound),
      switchMap(({ sessionCode, roundNumber }) =>
        this.trainingService.getRound(sessionCode, roundNumber).pipe(
          switchMap((round) => of(loadTrainingRoundSuccess({ round }))),
          catchError((error) =>
            of(loadTrainingRoundFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  // ---------------- Matches / score ----------------

  startTrainingMatch$ = createEffect(() =>
    this.actions$.pipe(
      ofType(startTrainingMatch),
      concatMap(({ sessionCode, matchId, participantCode }) =>
        this.trainingService.startMatch(sessionCode, matchId, participantCode).pipe(
          switchMap((match) => of(startTrainingMatchSuccess({ match }))),
          catchError((error) =>
            of(startTrainingMatchFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  updateTrainingScore$ = createEffect(() =>
    this.actions$.pipe(
      ofType(updateTrainingScore),
      withLatestFrom(this.store.select(selectTrainingParticipantCurrentMatch)),
      map(([request, onScreen]) => ({
        request,
        base: this.scoreEntryBase.atClick(request.matchId, onScreen?.match),
      })),
      debounceTime(environment.apiConfiguration.delayToUpdateScore ?? 0),
      tap(({ request }) => this.scoreEntryBase.sent(request)),
      // concatMap, not switchMap: cancelling an HTTP call does not stop the server from processing
      // it, so two in-flight scores could be saved out of order. Sent one after the other, the
      // last score typed is the last one saved.
      concatMap(({ request, base }) =>
        this.trainingService
          .updateScore(
            request.sessionCode,
            request.matchId,
            request.participantCode,
            request.scoreA,
            request.scoreB,
            base,
          )
          .pipe(
            map((match) => updateTrainingScoreSuccess({ match })),
            catchError((error) =>
              isStaleScoreError(error)
                ? of(
                    updateTrainingScoreConflict(),
                    loadTrainingParticipantCurrentMatch({
                      sessionCode: request.sessionCode,
                      participantCode: request.participantCode,
                    }),
                    staleScoreNotification(),
                  )
                : of(updateTrainingScoreFailure({ error: convertErrorToString(error) })),
            ),
            finalize(() => this.scoreEntryBase.answered(request)),
          ),
      ),
    ),
  );

  validateTrainingMatch$ = createEffect(() =>
    this.actions$.pipe(
      ofType(validateTrainingMatch),
      // The score on screen is sent with the validation: the server refuses it if it changed.
      concatMap(({ sessionCode, matchId, participantCode, opponentParticipantCode }) =>
        this.store.select(selectTrainingParticipantCurrentMatch).pipe(
          take(1),
          switchMap((current) =>
            this.trainingService.validateMatch(
              sessionCode,
              matchId,
              participantCode,
              opponentParticipantCode,
              expectedScoreOf(current?.match, matchId),
            ),
          ),
          map((match) => validateTrainingMatchSuccess({ match })),
          catchError((error) =>
            isStaleScoreError(error)
              ? of(
                  validateTrainingMatchConflict(),
                  loadTrainingParticipantCurrentMatch({ sessionCode, participantCode }),
                  staleScoreNotification(STALE_VALIDATION_MESSAGE),
                )
              : of(validateTrainingMatchFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  adminUpdateTrainingScore$ = createEffect(() =>
    this.actions$.pipe(
      ofType(adminUpdateTrainingScore),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ sessionCode, matchId, scoreA, scoreB }, adminInfo]) =>
        this.trainingService
          .adminUpdateScore(sessionCode, matchId, adminInfo?.password ?? '', scoreA, scoreB)
          .pipe(
            // A corrected score changes the leaderboard: it is reloaded right after.
            switchMap((match) =>
              of(
                adminUpdateTrainingScoreSuccess({ match }),
                loadTrainingLeaderboard({ sessionCode }),
              ),
            ),
            catchError((error) =>
              of(adminUpdateTrainingScoreFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  // ---------------- Disconnect / errors ----------------

  disconnectTrainingAdministrator$ = createEffect(() =>
    this.actions$.pipe(
      ofType(disconnectTrainingAdministrator, createTraining),
      switchMap(() =>
        of(
          resetTraining(),
          removeLocalStorageData({ key: STORAGE_TRAINING_CODE_KEY }),
          removeLocalStorageData({ key: STORAGE_TRAINING_PASSWORD_KEY }),
        ),
      ),
    ),
  );

  setTrainingAdminMember$ = createEffect(() =>
    this.actions$.pipe(
      ofType(setTrainingAdminMember),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ code, memberId }, adminInfo]) =>
        this.trainingService.setAdminMember(code, adminInfo?.password ?? '', memberId).pipe(
          switchMap((training) => of(setTrainingAdminMemberSuccess({ training }))),
          catchError((error) =>
            of(setTrainingAdminMemberFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  // ---------------- Stats ----------------

  loadClubRanking$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadClubRanking),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      switchMap(([{ seasonId }, adminInfo]) =>
        this.trainingStatsService
          .getClubRanking(adminInfo?.code ?? '', adminInfo?.password ?? '', seasonId)
          .pipe(
            map((ranking) => loadClubRankingSuccess({ ranking })),
            catchError((error) =>
              of(loadClubRankingFailure({ error: convertErrorToString(error) })),
            ),
          ),
      ),
    ),
  );

  // The same ranking for a player, from their club and member codes.
  loadClubMemberRanking$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadClubMemberRanking),
      switchMap(({ clubCode, memberCode, seasonId }) =>
        this.trainingStatsService.getClubMemberRanking(clubCode, memberCode, seasonId).pipe(
          map((ranking) => loadClubRankingSuccess({ ranking })),
          catchError((error) => of(loadClubRankingFailure({ error: convertErrorToString(error) }))),
        ),
      ),
    ),
  );

  createSeason$ = createEffect(() =>
    this.actions$.pipe(
      ofType(createSeason),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ input }, adminInfo]) =>
        this.trainingStatsService
          .createSeason(adminInfo?.code ?? '', adminInfo?.password ?? '', input)
          .pipe(
            map((seasons) => manageSeasonSuccess({ seasons })),
            catchError((error) => of(manageSeasonFailure({ error: convertErrorToString(error) }))),
          ),
      ),
    ),
  );

  updateSeason$ = createEffect(() =>
    this.actions$.pipe(
      ofType(updateSeason),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ seasonId, input }, adminInfo]) =>
        this.trainingStatsService
          .updateSeason(adminInfo?.code ?? '', adminInfo?.password ?? '', seasonId, input)
          .pipe(
            map((seasons) => manageSeasonSuccess({ seasons })),
            catchError((error) => of(manageSeasonFailure({ error: convertErrorToString(error) }))),
          ),
      ),
    ),
  );

  deleteSeason$ = createEffect(() =>
    this.actions$.pipe(
      ofType(deleteSeason),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ seasonId }, adminInfo]) =>
        this.trainingStatsService
          .deleteSeason(adminInfo?.code ?? '', adminInfo?.password ?? '', seasonId)
          .pipe(
            map((seasons) => manageSeasonSuccess({ seasons })),
            catchError((error) => of(manageSeasonFailure({ error: convertErrorToString(error) }))),
          ),
      ),
    ),
  );

  // The ranking stays on the season it shows when that season still exists; a season deleted (or
  // an unknown one) sends it back to the default season.
  reloadClubRankingAfterSeasonChange$ = createEffect(() =>
    this.actions$.pipe(
      ofType(manageSeasonSuccess),
      withLatestFrom(this.store.select(selectClubRanking)),
      map(([{ seasons }, ranking]) => {
        const shown = ranking?.seasonId;
        const stillThere =
          shown === ALL_SEASONS_ID || seasons.some((season) => season.id === shown);
        return loadClubRanking({ seasonId: shown && stillThere ? shown : undefined });
      }),
    ),
  );

  setSessionCountsInStats$ = createEffect(() =>
    this.actions$.pipe(
      ofType(setSessionCountsInStats),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ sessionCode, countsInStats }, adminInfo]) =>
        this.trainingService
          .setSessionCountsInStats(sessionCode, adminInfo?.password ?? '', countsInStats)
          .pipe(
            map(() => setSessionCountsInStatsSuccess()),
            catchError((error) =>
              of(
                setSessionCountsInStatsFailure({
                  sessionCode,
                  previous: !countsInStats,
                  error: convertErrorToString(error),
                }),
              ),
            ),
          ),
      ),
    ),
  );

  // The ranking moves with the switch: same season again.
  reloadClubRankingAfterCountsInStatsChange$ = createEffect(() =>
    this.actions$.pipe(
      ofType(setSessionCountsInStatsSuccess),
      withLatestFrom(this.store.select(selectClubRanking)),
      map(([, ranking]) => loadClubRanking({ seasonId: ranking?.seasonId })),
    ),
  );

  loadMemberStats$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadMemberStats),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      switchMap(([{ memberId, seasonId }, adminInfo]) =>
        this.trainingStatsService
          .getMemberStats(adminInfo?.code ?? '', adminInfo?.password ?? '', memberId, seasonId)
          .pipe(
            map((stats) => loadMemberStatsSuccess({ stats, live: false })),
            catchError((error) =>
              of(
                loadMemberStatsFailure({
                  error: convertErrorToString(error),
                  status: httpStatusOf(error),
                }),
              ),
            ),
          ),
      ),
    ),
  );

  loadOwnStats$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadOwnStats),
      // In order, none cancelled: a resync's silent load must neither drop a live answer (its
      // toast) nor let it land first (it would toast tiers missed while away, the silent one
      // syncing the seen badges too late).
      concatMap(({ sessionCode, participantCode, seasonId, live }) =>
        this.ownStatsOutcome(
          this.trainingStatsService.getOwnStats(sessionCode, participantCode, seasonId),
          seasonId,
          live ?? false,
        ),
      ),
    ),
  );

  // The statistics of the player signed in with the club and member codes: same answers as above.
  loadClubMemberStats$ = createEffect(() =>
    this.actions$.pipe(
      ofType(loadClubMemberStats),
      concatMap(({ clubCode, memberCode, seasonId }) =>
        this.ownStatsOutcome(
          this.trainingStatsService.getClubMemberStats(clubCode, memberCode, seasonId),
          seasonId,
          false,
        ),
      ),
    ),
  );

  private ownStatsOutcome(
    request$: Observable<TrainingMemberStatsDto>,
    seasonId: string | undefined,
    live: boolean,
  ) {
    return request$.pipe(
      map((stats) => loadMemberStatsSuccess({ stats, live })),
      // A guest has no statistics: not an error worth a toast on their session page.
      catchError((error) =>
        of(
          error instanceof HttpErrorResponse && error.status === 404
            ? loadOwnStatsUnavailable()
            : loadMemberStatsFailure({
                error: convertErrorToString(error),
                status: httpStatusOf(error),
              }),
        ),
      ),
      // Another season picked since: this answer (or failure) is for a pick the player left,
      // the page keeps loading the last one. The session page never picks one: unaffected.
      withLatestFrom(this.store.select(selectOwnStatsSeasonId)),
      filter(([, lastSeasonId]) => lastSeasonId === (seasonId ?? null)),
      map(([result]) => result),
    );
  }

  // The refusal for an unvalidated match is shown on the page, next to the close button. Any
  // other failure (network, server, expired password) would leave no message at all.
  closeSessionErrors$ = createEffect(() =>
    this.actions$.pipe(
      ofType(closeTrainingSessionFailure),
      withLatestFrom(this.store.select(selectTrainingRounds)),
      filter(([, rounds]) => !hasUnvalidatedMatchInLatestRound(rounds)),
      map(([{ error }]) =>
        addNotification({
          notification: {
            id: newId(),
            message: error,
            typeIcon: 'error',
            type: 'error',
            createdAt: Date.now(),
          },
        }),
      ),
    ),
  );

  regenerateTrainingMemberCode$ = createEffect(() =>
    this.actions$.pipe(
      ofType(regenerateTrainingMemberCode),
      withLatestFrom(this.store.select(selectCurrentTrainingAdminInformations)),
      concatMap(([{ code, memberId }, adminInfo]) =>
        this.trainingService.regenerateMemberCode(code, memberId, adminInfo?.password ?? '').pipe(
          switchMap((member) => of(regenerateTrainingMemberCodeSuccess({ member }))),
          catchError((error) =>
            of(regenerateTrainingMemberCodeFailure({ error: convertErrorToString(error) })),
          ),
        ),
      ),
    ),
  );

  trainingActionErrors$ = createEffect(() =>
    this.actions$.pipe(
      ofType(
        connectTrainingAdministratorFailure,
        connectTrainingSessionAdministratorFailure,
        loadTrainingSessionsFailure,
        loadTrainingRoundsFailure,
        updateTrainingAdministratorInformationsFailure,
        addTrainingMemberFailure,
        renameTrainingMemberFailure,
        regenerateTrainingMemberCodeFailure,
        removeTrainingMemberFailure,
        setTrainingAdminMemberFailure,
        createTrainingSessionFailure,
        checkinTrainingParticipantFailure,
        removeTrainingParticipantFailure,
        createTrainingTeamFailure,
        dissolveTrainingTeamFailure,
        generateTrainingRoundFailure,
        cancelTrainingRoundFailure,
        startTrainingMatchFailure,
        updateTrainingScoreFailure,
        validateTrainingMatchFailure,
        adminUpdateTrainingScoreFailure,
        loadClubRankingFailure,
        setSessionCountsInStatsFailure,
        // No manageSeasonFailure: the season popup shows it, open on the form it refused.
        loadMemberStatsFailure,
      ),
      map(({ error }) =>
        addNotification({
          notification: {
            id: newId(),
            message: error,
            typeIcon: 'error',
            type: 'error',
            createdAt: Date.now(),
          },
        }),
      ),
    ),
  );
}

function hasUnvalidatedMatchInLatestRound(rounds: TrainingRoundDto[]): boolean {
  const latest = rounds.reduce<Nullable<TrainingRoundDto>>(
    (last, round) => (!last || round.roundNumber > last.roundNumber ? round : last),
    null,
  );
  return !!latest?.matches.some((match) => !match.isBye && match.status !== 'VALIDATED');
}

/** HTTP status of a refusal from the server; null for anything else (network, code error). */
function httpStatusOf(error: unknown): number | null {
  return error instanceof HttpErrorResponse && error.status > 0 ? error.status : null;
}

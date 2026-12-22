import { createReducer, on } from '@ngrx/store';
import {
  createTraining,
  createTrainingFailure,
  createTrainingSuccess,
  disconnectTrainingAdministrator,
  forgetTrainingClubAccess,
  forgetTrainingGuestAccess,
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
  dismissTrainingCheckinHandoff,
  loadTrainingClubLeaderboard,
  loadTrainingClubLeaderboardFailure,
  loadTrainingClubLeaderboardSuccess,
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
  spectateTrainingSession,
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
  updateTrainingScoreFailure,
  updateTrainingScoreConflict,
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
  loadClubMemberStats,
  loadMemberStats,
  loadMemberStatsFailure,
  loadMemberStatsSuccess,
  loadOwnStats,
  loadOwnStatsUnavailable,
  manageSeasonFailure,
  manageSeasonSuccess,
  createSeason,
  deleteSeason,
  setSessionCountsInStats,
  setSessionCountsInStatsFailure,
  updateSeason,
} from './training.stats.actions';
import {
  isClubViewOf,
  isSessionFinished,
  TrainingCurrentMatchDto,
  TrainingMatchDto,
  TrainingParticipantAdminDto,
  TrainingRoundDto,
  TrainingSessionAdminDto,
  TrainingSessionStatus,
  TrainingState,
} from './training.models';
import { Nullable } from 'src/app/models/nullable.model';
import {
  resyncPending,
  wsTrainingClubLeaderboardUpdated,
  wsTrainingLeaderboardUpdated,
  wsTrainingMatchUpdated,
  wsTrainingRoundCancelled,
  wsTrainingRoundGenerated,
  wsTrainingSessionUpdated,
} from '../realtime/realtime.actions';
import { updateLocalStorageData } from '../app-config/app-config.actions';
import {
  STORAGE_TRAINING_CODE_KEY,
  STORAGE_TRAINING_PASSWORD_KEY,
  STORAGE_TRAINING_CLUB_CODE_KEY,
  STORAGE_TRAINING_MEMBER_CODE_KEY,
  STORAGE_TRAINING_GUEST_SESSION_CODE_KEY,
  STORAGE_TRAINING_GUEST_CODE_KEY,
} from '../app-config/app-config.effects';

export const initialTrainingState: TrainingState = {
  training: { data: null, isLoading: false, error: null },
  adminInformations: null,
  participantInformations: null,
  clubInformations: null,
  guestInformations: null,
  clubView: { data: null, isLoading: false, error: null },
  clubViewOwner: null,
  clubViewErrorStatus: null,
  clubViewMoreLoading: false,
  clubViewMoreError: null,
  requestStatus: {
    trainingCreation: { isLoading: false, error: null },
    updateTraining: { isLoading: false, error: null },
    addMember: { isLoading: false, error: null },
    renameMember: { isLoading: false, error: null },
    regenerateMemberCode: { isLoading: false, error: null },
    setAdminMember: { isLoading: false, error: null },
    removeMember: { isLoading: false, error: null },
    createSession: { isLoading: false, error: null },
    closeSession: { isLoading: false, error: null },
    checkinParticipant: { isLoading: false, error: null },
    removeParticipant: { isLoading: false, error: null },
    createTeam: { isLoading: false, error: null },
    dissolveTeam: { isLoading: false, error: null },
    generateRound: { isLoading: false, error: null },
    cancelRound: { isLoading: false, error: null },
    startMatch: { isLoading: false, error: null },
    updateScore: { isLoading: false, error: null },
    validateMatch: { isLoading: false, error: null },
    adminUpdateScore: { isLoading: false, error: null },
  },
  lastRequestedCode: null,
  sessions: { data: [], isLoading: false, error: null },
  currentSession: { data: null, isLoading: false, error: null },
  currentSessionErrorStatus: null,
  previousSessionSettings: { data: null, isLoading: false, error: null },
  lastCheckedInParticipant: null,
  checkinBaseline: null,
  rounds: { data: [], isLoading: false, error: null },
  currentRound: { data: null, isLoading: false, error: null },
  leaderboard: { data: [], isLoading: false, error: null },
  clubLeaderboard: { data: [], isLoading: false, error: null },
  participantCurrentMatch: { data: null, isLoading: false, error: null },
  participantHistory: { data: [], isLoading: false, error: null },
  participantAwaitingResync: false,
  clubRanking: { data: null, isLoading: false, error: null },
  memberStats: { data: null, isLoading: false, error: null },
  memberStatsLive: false,
  memberStatsErrorStatus: null,
  ownStatsSeasonId: null,
  manageSeason: { data: null, isLoading: false, error: null },
};

function replaceMatchInRound(round: TrainingRoundDto, match: TrainingMatchDto): TrainingRoundDto {
  return {
    ...round,
    matches: round.matches.map((m) => (m.id === match.id ? match : m)),
  };
}

// A round regenerated or received by websocket replaces the one with the same identity instead of
// adding itself: the author of the action receives the HTTP response *and* the websocket broadcast.
function upsertRound(rounds: TrainingRoundDto[], round: TrainingRoundDto): TrainingRoundDto[] {
  const isKnown = rounds.some((existing) => existing.id === round.id);
  return isKnown
    ? rounds.map((existing) => (existing.id === round.id ? round : existing))
    : [...rounds, round];
}

// A session is only closed (or cancelled) once its rounds are all closed (the server closes the
// current one with it): the rounds in memory follow, without reloading them.
function withRoundsClosedIfSessionClosed(
  state: TrainingState,
  sessionStatus: TrainingSessionStatus,
): TrainingState {
  if (!isSessionFinished(sessionStatus)) {
    return state;
  }
  const close = (round: TrainingRoundDto): TrainingRoundDto =>
    round.status === 'OPEN' ? { ...round, status: 'CLOSED' } : round;
  return {
    ...state,
    rounds: { ...state.rounds, data: state.rounds.data.map(close) },
    currentRound: {
      ...state.currentRound,
      data: state.currentRound.data ? close(state.currentRound.data) : null,
    },
  };
}

function isInMatch(match: TrainingMatchDto, participantId: string): boolean {
  return [match.teamA, match.teamB].some((team) =>
    (team?.members ?? []).some((member) => member.id === participantId),
  );
}

// The history is only fetched when the page opens: the broadcasts have to keep it up to date, as
// they do for the card. A match first seen here belongs to a new round and goes last, in play order.
function upsertHistoryMatch(
  history: TrainingMatchDto[],
  match: TrainingMatchDto,
): TrainingMatchDto[] {
  return history.some((existing) => existing.id === match.id)
    ? history.map((existing) => (existing.id === match.id ? match : existing))
    : [...history, match];
}

/**
 * Recomputes the "my match" view from a broadcast round: the side containing the participant is the
 * one being looked for. Absent from the round, they have just been checked in and will join the
 * next one.
 */
function withParticipantMatchFromRound(
  current: Nullable<TrainingCurrentMatchDto>,
  round: TrainingRoundDto,
): Nullable<TrainingCurrentMatchDto> {
  if (!current) {
    return current;
  }

  const match = round.matches.find((m) => isInMatch(m, current.participant.id)) ?? null;

  return {
    ...current,
    match,
    roundNumber: round.roundNumber,
    sitOut: match ? match.isBye : true,
  };
}

/**
 * The backend returns the whole session after a check-in, not the participant who checked in: they
 * are found by comparing with the session held in memory just before.
 *
 * Two cases give the same result on screen: a new row (first arrival), or a row switched from
 * "left" back to "present" - a returning member takes their identity back, hence their code, rather
 * than getting a new one.
 */
function findAddedParticipant(
  previousParticipants: Pick<TrainingParticipantAdminDto, 'id' | 'status'>[],
  nextSession: TrainingSessionAdminDto,
): Nullable<TrainingParticipantAdminDto> {
  const previousStatuses = new Map(previousParticipants.map((p) => [p.id, p.status]));

  return (
    nextSession.participants.find(
      (participant) =>
        participant.status === 'PRESENT' && previousStatuses.get(participant.id) !== 'PRESENT',
    ) ?? null
  );
}

export const trainingReducer = createReducer(
  initialTrainingState,

  // Training creation
  on(createTraining, (state) => ({
    ...state,
    adminInformations: initialTrainingState.adminInformations,
    requestStatus: {
      ...state.requestStatus,
      trainingCreation: { isLoading: true, error: null },
    },
  })),
  on(createTrainingSuccess, (state, { training, password }) => ({
    ...state,
    training: { data: training, isLoading: false, error: null },
    adminInformations: { code: training.code, password },
    requestStatus: {
      ...state.requestStatus,
      trainingCreation: { isLoading: false, error: null },
    },
  })),
  on(createTrainingFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      trainingCreation: { isLoading: false, error },
    },
  })),

  // Join training session as participant
  on(loadTrainingParticipantCurrentMatch, (state) => ({
    ...state,
    participantCurrentMatch: { ...state.participantCurrentMatch, isLoading: true, error: null },
  })),
  on(
    loadTrainingParticipantCurrentMatchSuccess,
    (state, { sessionCode, participantCode, currentMatch }) => ({
      ...state,
      participantCurrentMatch: { data: currentMatch, isLoading: false, error: null },
      participantInformations: { sessionCode, participantCode },
      participantAwaitingResync: false,
      // The match is now the server's: a score that failed to go out before no longer matters.
      requestStatus: {
        ...state.requestStatus,
        updateScore: { isLoading: false, error: null },
      },
    }),
  ),
  // A failed reload (timeout and retry included) keeps the entry locked: the score shown may be
  // stale. The next resync signal (network, foreground, websocket) tries again.
  on(loadTrainingParticipantCurrentMatchFailure, (state, { error }) => ({
    ...state,
    participantCurrentMatch: { ...state.participantCurrentMatch, isLoading: false, error },
  })),
  on(resyncPending, (state) => ({ ...state, participantAwaitingResync: true })),
  on(forgetTrainingParticipantCodes, (state) => ({
    ...state,
    participantInformations: null,
  })),

  // Club view of the signed-in member
  on(loadTrainingClubView, (state) => ({
    ...state,
    clubView: { ...state.clubView, isLoading: true, error: null },
    clubViewErrorStatus: null,
    clubViewMoreLoading: false,
    clubViewMoreError: null,
  })),
  on(loadTrainingClubViewSuccess, (state, { clubCode, memberCode, view, loadedAt }) => ({
    ...state,
    clubView: { data: view, isLoading: false, error: null },
    clubInformations: { clubCode, memberCode },
    // Without a time, the view counts as old: pages that want a fresh one ask again.
    clubViewOwner: { clubCode, memberCode, loadedAt: loadedAt ?? 0 },
  })),
  on(loadTrainingClubViewFailure, (state, { error, status }) => ({
    ...state,
    clubView: { data: null, isLoading: false, error },
    clubViewOwner: null,
    clubViewErrorStatus: status ?? null,
  })),
  on(loadMoreTrainingClubSessions, (state) => ({
    ...state,
    clubViewMoreLoading: true,
    clubViewMoreError: null,
  })),
  on(loadMoreTrainingClubSessionsSuccess, (state, { clubCode, memberCode, view }) => {
    const current = state.clubView.data;
    // The page belongs to another sign-in than the list in memory: it must not be mixed into it.
    if (!current || !isClubViewOf(state.clubViewOwner, clubCode, memberCode)) {
      return { ...state, clubViewMoreLoading: false };
    }
    const known = new Set(current.sessions.map((session) => session.code));
    const added = view.sessions.filter((session) => !known.has(session.code));
    return {
      ...state,
      clubView: {
        ...state.clubView,
        data: {
          ...current,
          sessions: [...current.sessions, ...added],
          pastTotal: view.pastTotal,
        },
      },
      clubViewMoreLoading: false,
    };
  }),
  on(loadMoreTrainingClubSessionsFailure, (state, { error }) => ({
    ...state,
    clubViewMoreLoading: false,
    clubViewMoreError: error,
  })),
  on(forgetTrainingClubAccess, (state) => ({
    ...state,
    clubInformations: null,
  })),
  on(forgetTrainingGuestAccess, (state) => ({
    ...state,
    guestInformations: null,
  })),

  // Load participant history
  on(loadTrainingParticipantHistory, (state) => ({
    ...state,
    participantHistory: { ...state.participantHistory, isLoading: true, error: null },
  })),
  on(loadTrainingParticipantHistorySuccess, (state, { history }) => ({
    ...state,
    participantHistory: { data: history, isLoading: false, error: null },
  })),
  on(loadTrainingParticipantHistoryFailure, (state, { error }) => ({
    ...state,
    participantHistory: { ...state.participantHistory, isLoading: false, error },
  })),

  // Admin connection
  on(updateLocalStorageData, (state, { data }) => ({
    ...state,
    adminInformations:
      typeof data[STORAGE_TRAINING_CODE_KEY] === 'string' ||
      typeof data[STORAGE_TRAINING_PASSWORD_KEY] === 'string'
        ? {
            ...(state.adminInformations || {}),
            code: data[STORAGE_TRAINING_CODE_KEY] as string,
            password: data[STORAGE_TRAINING_PASSWORD_KEY] as string,
          }
        : state.adminInformations,
    clubInformations:
      typeof data[STORAGE_TRAINING_CLUB_CODE_KEY] === 'string' &&
      typeof data[STORAGE_TRAINING_MEMBER_CODE_KEY] === 'string'
        ? {
            clubCode: data[STORAGE_TRAINING_CLUB_CODE_KEY] as string,
            memberCode: data[STORAGE_TRAINING_MEMBER_CODE_KEY] as string,
          }
        : state.clubInformations,
    guestInformations:
      typeof data[STORAGE_TRAINING_GUEST_SESSION_CODE_KEY] === 'string' &&
      typeof data[STORAGE_TRAINING_GUEST_CODE_KEY] === 'string'
        ? {
            sessionCode: data[STORAGE_TRAINING_GUEST_SESSION_CODE_KEY] as string,
            participantCode: data[STORAGE_TRAINING_GUEST_CODE_KEY] as string,
          }
        : state.guestInformations,
  })),
  on(connectTrainingAdministrator, (state, { code, password }) => ({
    ...state,
    training: { ...state.training, isLoading: true },
    adminInformations: { code, password },
  })),
  on(connectTrainingAdministratorSuccess, (state, { training }) => ({
    ...state,
    training: { data: training, isLoading: false, error: null },
  })),
  on(connectTrainingAdministratorFailure, (state, { error }) => ({
    ...state,
    training: { ...state.training, isLoading: false, error },
    adminInformations: null,
  })),

  // Update training informations
  on(updateTrainingAdministratorInformations, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      updateTraining: { isLoading: true, error: null },
    },
  })),
  on(updateTrainingAdministratorInformationsSuccess, (state, { training }) => ({
    ...state,
    training: { ...state.training, data: training },
    requestStatus: {
      ...state.requestStatus,
      updateTraining: { isLoading: false, error: null },
    },
  })),
  on(updateTrainingAdministratorInformationsFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      updateTraining: { isLoading: false, error },
    },
  })),

  // Add member
  on(addTrainingMember, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      addMember: { isLoading: true, error: null },
    },
  })),
  on(addTrainingMemberSuccess, (state, { training }) => ({
    ...state,
    training: { ...state.training, data: training },
    requestStatus: {
      ...state.requestStatus,
      addMember: { isLoading: false, error: null },
    },
  })),
  on(addTrainingMemberFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      addMember: { isLoading: false, error },
    },
  })),

  // Rename member
  on(renameTrainingMember, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      renameMember: { isLoading: true, error: null },
    },
  })),
  // A rename and an admin player change can be saved together, and their responses come back in
  // any order: each one only applies what it changed, otherwise the last response would undo the
  // other with what it read before.
  on(renameTrainingMemberSuccess, (state, { training }) => ({
    ...state,
    training: {
      ...state.training,
      data: state.training.data ? { ...state.training.data, members: training.members } : training,
    },
    requestStatus: {
      ...state.requestStatus,
      renameMember: { isLoading: false, error: null },
    },
  })),
  on(renameTrainingMemberFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      renameMember: { isLoading: false, error },
    },
  })),

  // Regenerate member code: the API returns this member only, swapped in place in the list.
  on(regenerateTrainingMemberCode, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      regenerateMemberCode: { isLoading: true, error: null },
    },
  })),
  on(regenerateTrainingMemberCodeSuccess, (state, { member }) => ({
    ...state,
    training: {
      ...state.training,
      data: state.training.data && {
        ...state.training.data,
        members: state.training.data.members.map((m) => (m.id === member.id ? member : m)),
      },
    },
    requestStatus: {
      ...state.requestStatus,
      regenerateMemberCode: { isLoading: false, error: null },
    },
  })),
  on(regenerateTrainingMemberCodeFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      regenerateMemberCode: { isLoading: false, error },
    },
  })),

  // Remove member
  on(removeTrainingMember, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      removeMember: { isLoading: true, error: null },
    },
  })),
  // Admin player
  on(setTrainingAdminMember, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      setAdminMember: { isLoading: true, error: null },
    },
  })),
  on(setTrainingAdminMemberSuccess, (state, { training }) => ({
    ...state,
    training: {
      ...state.training,
      data: state.training.data
        ? { ...state.training.data, adminMemberId: training.adminMemberId }
        : training,
    },
    requestStatus: {
      ...state.requestStatus,
      setAdminMember: { isLoading: false, error: null },
    },
  })),
  on(setTrainingAdminMemberFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      setAdminMember: { isLoading: false, error },
    },
  })),
  on(removeTrainingMemberSuccess, (state, { training }) => ({
    ...state,
    training: { ...state.training, data: training },
    requestStatus: {
      ...state.requestStatus,
      removeMember: { isLoading: false, error: null },
    },
  })),
  on(removeTrainingMemberFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      removeMember: { isLoading: false, error },
    },
  })),

  // Create session
  on(createTrainingSession, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      createSession: { isLoading: true, error: null },
    },
  })),
  on(createTrainingSessionSuccess, (state, { session }) => ({
    ...state,
    currentSession: { data: session, isLoading: false, error: null },
    sessions: {
      ...state.sessions,
      // Listed most recent first, like the server sends them.
      data: [
        {
          code: session.code,
          name: session.name,
          date: session.date,
          status: session.status,
          participantsCount: session.participants.length,
          countsInStats: true,
        },
        ...state.sessions.data,
      ],
    },
    requestStatus: {
      ...state.requestStatus,
      createSession: { isLoading: false, error: null },
    },
  })),
  on(createTrainingSessionFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      createSession: { isLoading: false, error },
    },
  })),

  // List sessions
  on(loadTrainingSessions, (state) => ({
    ...state,
    sessions: { ...state.sessions, isLoading: true, error: null },
  })),
  on(loadTrainingSessionsSuccess, (state, { sessions }) => ({
    ...state,
    sessions: { data: sessions, isLoading: false, error: null },
  })),
  on(loadTrainingSessionsFailure, (state, { error }) => ({
    ...state,
    sessions: { ...state.sessions, isLoading: false, error },
  })),

  // Load session (public)
  // Another session is followed: what the store holds (a session seen before, the player's own)
  // must not be shown under its code while it loads, nor for ever if the load fails.
  on(spectateTrainingSession, (state, { sessionCode }) =>
    state.currentSession.data?.code === sessionCode
      ? state
      : {
          ...state,
          currentSession: initialTrainingState.currentSession,
          rounds: initialTrainingState.rounds,
          currentRound: initialTrainingState.currentRound,
          leaderboard: initialTrainingState.leaderboard,
          clubLeaderboard: initialTrainingState.clubLeaderboard,
        },
  ),
  on(loadTrainingSessionPublic, (state) => ({
    ...state,
    currentSessionErrorStatus: null,
    currentSession: { ...state.currentSession, isLoading: true, error: null },
  })),
  on(loadTrainingSessionPublicSuccess, (state, { session }) => ({
    ...state,
    currentSession: { data: session, isLoading: false, error: null },
  })),
  on(loadTrainingSessionPublicFailure, (state, { error, status }) => ({
    ...state,
    currentSessionErrorStatus: status ?? null,
    currentSession: { ...state.currentSession, isLoading: false, error },
  })),

  // Settings of a past session, read for the creation page
  on(loadTrainingSessionSettings, (state) => ({
    ...state,
    previousSessionSettings: { ...state.previousSessionSettings, isLoading: true, error: null },
  })),
  on(loadTrainingSessionSettingsSuccess, (state, { session }) => ({
    ...state,
    previousSessionSettings: { data: session, isLoading: false, error: null },
  })),
  on(loadTrainingSessionSettingsFailure, (state, { error }) => ({
    ...state,
    previousSessionSettings: { ...state.previousSessionSettings, isLoading: false, error },
  })),

  // Connect to session as admin
  on(connectTrainingSessionAdministrator, (state) => ({
    ...state,
    currentSession: { ...state.currentSession, isLoading: true, error: null },
    // Switching session: the displayed code would no longer concern the one being looked at.
    lastCheckedInParticipant: null,
    // Nor would a refused closing of the previous session.
    requestStatus: {
      ...state.requestStatus,
      closeSession: { isLoading: false, error: null },
    },
  })),
  on(connectTrainingSessionAdministratorSuccess, (state, { session }) => ({
    ...state,
    currentSession: { data: session, isLoading: false, error: null },
  })),
  on(connectTrainingSessionAdministratorFailure, (state, { error }) => ({
    ...state,
    currentSession: { ...state.currentSession, isLoading: false, error },
  })),

  // Close session
  on(closeTrainingSession, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      closeSession: { isLoading: true, error: null },
    },
  })),
  on(closeTrainingSessionSuccess, (state, { session }) => ({
    ...withRoundsClosedIfSessionClosed(state, session.status),
    currentSession: { ...state.currentSession, data: session },
    sessions: {
      ...state.sessions,
      data: state.sessions.data.map((s) =>
        s.code === session.code ? { ...s, status: session.status } : s,
      ),
    },
    requestStatus: {
      ...state.requestStatus,
      closeSession: { isLoading: false, error: null },
    },
  })),
  on(closeTrainingSessionFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      closeSession: { isLoading: false, error },
    },
  })),

  // Checkin participant
  on(checkinTrainingParticipant, (state) => ({
    ...state,
    checkinBaseline: (state.currentSession.data?.participants ??
      []) as TrainingParticipantAdminDto[],
    requestStatus: {
      ...state.requestStatus,
      checkinParticipant: { isLoading: true, error: null },
    },
  })),
  on(checkinTrainingParticipantSuccess, (state, { session }) => ({
    ...state,
    currentSession: { ...state.currentSession, data: session },
    lastCheckedInParticipant: findAddedParticipant(
      state.checkinBaseline ?? state.currentSession.data?.participants ?? [],
      session,
    ),
    checkinBaseline: null,
    requestStatus: {
      ...state.requestStatus,
      checkinParticipant: { isLoading: false, error: null },
    },
  })),
  on(dismissTrainingCheckinHandoff, (state) => ({
    ...state,
    lastCheckedInParticipant: null,
  })),
  on(checkinTrainingParticipantFailure, (state, { error }) => ({
    ...state,
    checkinBaseline: null,
    requestStatus: {
      ...state.requestStatus,
      checkinParticipant: { isLoading: false, error },
    },
  })),

  // Remove participant
  on(removeTrainingParticipant, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      removeParticipant: { isLoading: true, error: null },
    },
  })),
  on(removeTrainingParticipantSuccess, (state, { session }) => ({
    ...state,
    currentSession: { ...state.currentSession, data: session },
    requestStatus: {
      ...state.requestStatus,
      removeParticipant: { isLoading: false, error: null },
    },
  })),
  on(removeTrainingParticipantFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      removeParticipant: { isLoading: false, error },
    },
  })),

  // Leaderboard
  on(loadTrainingClubLeaderboard, (state) => ({
    ...state,
    // Read from another session, the club leaderboard differs: the previous one is not shown.
    clubLeaderboard: { data: [], isLoading: true, error: null },
  })),
  on(loadTrainingClubLeaderboardSuccess, (state, { clubLeaderboard }) => ({
    ...state,
    clubLeaderboard: { data: clubLeaderboard, isLoading: false, error: null },
  })),
  on(loadTrainingClubLeaderboardFailure, (state, { error }) => ({
    ...state,
    clubLeaderboard: { ...state.clubLeaderboard, isLoading: false, error },
  })),
  on(loadTrainingLeaderboard, (state) => ({
    ...state,
    leaderboard: { ...state.leaderboard, isLoading: true, error: null },
  })),
  on(loadTrainingLeaderboardSuccess, (state, { leaderboard }) => ({
    ...state,
    leaderboard: { data: leaderboard, isLoading: false, error: null },
  })),
  on(loadTrainingLeaderboardFailure, (state, { error }) => ({
    ...state,
    leaderboard: { ...state.leaderboard, isLoading: false, error },
  })),

  // Create team
  on(createTrainingTeam, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      createTeam: { isLoading: true, error: null },
    },
  })),
  on(createTrainingTeamSuccess, (state, { session }) => ({
    ...state,
    currentSession: { ...state.currentSession, data: session },
    requestStatus: {
      ...state.requestStatus,
      createTeam: { isLoading: false, error: null },
    },
  })),
  on(createTrainingTeamFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      createTeam: { isLoading: false, error },
    },
  })),

  // Dissolve team
  on(dissolveTrainingTeam, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      dissolveTeam: { isLoading: true, error: null },
    },
  })),
  on(dissolveTrainingTeamSuccess, (state, { session }) => ({
    ...state,
    currentSession: { ...state.currentSession, data: session },
    requestStatus: {
      ...state.requestStatus,
      dissolveTeam: { isLoading: false, error: null },
    },
  })),
  on(dissolveTrainingTeamFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      dissolveTeam: { isLoading: false, error },
    },
  })),

  // Generate round
  on(generateTrainingRound, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      generateRound: { isLoading: true, error: null },
    },
  })),
  // The round itself arrives through the websocket broadcast (wsTrainingRoundGenerated): adding it
  // here too listed it twice.
  on(generateTrainingRoundSuccess, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      generateRound: { isLoading: false, error: null },
    },
  })),
  on(generateTrainingRoundFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      generateRound: { isLoading: false, error },
    },
  })),

  // Cancel round. As for the generation, the rounds change through the websocket broadcast
  // (wsTrainingRoundCancelled).
  on(cancelTrainingRound, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      cancelRound: { isLoading: true, error: null },
    },
  })),
  on(cancelTrainingRoundSuccess, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      cancelRound: { isLoading: false, error: null },
    },
  })),
  on(cancelTrainingRoundFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      cancelRound: { isLoading: false, error },
    },
  })),

  // List rounds
  on(loadTrainingRounds, (state) => ({
    ...state,
    rounds: { ...state.rounds, isLoading: true, error: null },
  })),
  on(loadTrainingRoundsSuccess, (state, { rounds }) => ({
    ...state,
    rounds: { data: rounds, isLoading: false, error: null },
  })),
  on(loadTrainingRoundsFailure, (state, { error }) => ({
    ...state,
    rounds: { ...state.rounds, isLoading: false, error },
  })),

  // Load single round
  on(loadTrainingRound, (state) => ({
    ...state,
    currentRound: { ...state.currentRound, isLoading: true, error: null },
  })),
  on(loadTrainingRoundSuccess, (state, { round }) => ({
    ...state,
    currentRound: { data: round, isLoading: false, error: null },
  })),
  on(loadTrainingRoundFailure, (state, { error }) => ({
    ...state,
    currentRound: { ...state.currentRound, isLoading: false, error },
  })),

  // Start match
  on(startTrainingMatch, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      startMatch: { isLoading: true, error: null },
    },
  })),
  on(startTrainingMatchSuccess, (state, { match }) => ({
    ...state,
    rounds: { ...state.rounds, data: state.rounds.data.map((r) => replaceMatchInRound(r, match)) },
    currentRound: {
      ...state.currentRound,
      data: state.currentRound.data ? replaceMatchInRound(state.currentRound.data, match) : null,
    },
    requestStatus: {
      ...state.requestStatus,
      startMatch: { isLoading: false, error: null },
    },
  })),
  on(startTrainingMatchFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      startMatch: { isLoading: false, error },
    },
  })),

  // Update score
  on(updateTrainingScore, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      updateScore: { isLoading: true, error: null },
    },
  })),
  on(updateTrainingScoreConflict, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      updateScore: { isLoading: false, error: null },
    },
  })),
  on(updateTrainingScoreSuccess, (state, { match }) => {
    const participantView = state.participantCurrentMatch.data;
    return {
      ...state,
      rounds: {
        ...state.rounds,
        data: state.rounds.data.map((r) => replaceMatchInRound(r, match)),
      },
      currentRound: {
        ...state.currentRound,
        data: state.currentRound.data ? replaceMatchInRound(state.currentRound.data, match) : null,
      },
      // The player's own card follows the saved score right away, without waiting for the
      // broadcast.
      participantCurrentMatch:
        participantView?.match?.id === match.id
          ? { ...state.participantCurrentMatch, data: { ...participantView, match } }
          : state.participantCurrentMatch,
      requestStatus: {
        ...state.requestStatus,
        updateScore: { isLoading: false, error: null },
      },
    };
  }),
  on(updateTrainingScoreFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      updateScore: { isLoading: false, error },
    },
  })),

  // Validate match
  on(validateTrainingMatch, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      validateMatch: { isLoading: true, error: null },
    },
  })),
  on(validateTrainingMatchSuccess, (state, { match }) => {
    const participantView = state.participantCurrentMatch.data;
    const isMyMatch = participantView?.match?.id === match.id;
    return {
      ...state,
      rounds: {
        ...state.rounds,
        data: state.rounds.data.map((r) => replaceMatchInRound(r, match)),
      },
      currentRound: {
        ...state.currentRound,
        data: state.currentRound.data ? replaceMatchInRound(state.currentRound.data, match) : null,
      },
      // The player's card and history show the validation even when the broadcast is missed.
      participantCurrentMatch: isMyMatch
        ? { ...state.participantCurrentMatch, data: { ...participantView, match } }
        : state.participantCurrentMatch,
      participantHistory: isMyMatch
        ? {
            ...state.participantHistory,
            data: upsertHistoryMatch(state.participantHistory.data, match),
          }
        : state.participantHistory,
      requestStatus: {
        ...state.requestStatus,
        validateMatch: { isLoading: false, error: null },
      },
    };
  }),
  on(validateTrainingMatchConflict, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      validateMatch: { isLoading: false, error: null },
    },
  })),
  on(validateTrainingMatchFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      validateMatch: { isLoading: false, error },
    },
  })),

  // Admin update score
  on(adminUpdateTrainingScore, (state) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      adminUpdateScore: { isLoading: true, error: null },
    },
  })),
  on(adminUpdateTrainingScoreSuccess, (state, { match }) => ({
    ...state,
    rounds: { ...state.rounds, data: state.rounds.data.map((r) => replaceMatchInRound(r, match)) },
    currentRound: {
      ...state.currentRound,
      data: state.currentRound.data ? replaceMatchInRound(state.currentRound.data, match) : null,
    },
    requestStatus: {
      ...state.requestStatus,
      adminUpdateScore: { isLoading: false, error: null },
    },
  })),
  on(adminUpdateTrainingScoreFailure, (state, { error }) => ({
    ...state,
    requestStatus: {
      ...state.requestStatus,
      adminUpdateScore: { isLoading: false, error },
    },
  })),

  // ---------------- Realtime ----------------
  // The admin room broadcasts the full view of the session: it replaces the one in memory,
  // provided it really is the session on screen.
  on(wsTrainingSessionUpdated, (state, { session }) =>
    state.currentSession.data?.code === session.code
      ? {
          ...withRoundsClosedIfSessionClosed(state, session.status),
          currentSession: { ...state.currentSession, data: session },
        }
      : state,
  ),
  on(wsTrainingRoundGenerated, (state, { round }) => {
    // On the player side, the broadcast round already contains their next match: it is found by its
    // identity rather than by another call to the server.
    const participantView = withParticipantMatchFromRound(
      state.participantCurrentMatch.data,
      round,
    );
    return {
      ...state,
      rounds: { ...state.rounds, data: upsertRound(state.rounds.data, round) },
      currentRound: { data: round, isLoading: false, error: null },
      participantCurrentMatch: { ...state.participantCurrentMatch, data: participantView },
      participantHistory: participantView?.match
        ? {
            ...state.participantHistory,
            data: upsertHistoryMatch(state.participantHistory.data, participantView.match),
          }
        : state.participantHistory,
    };
  }),
  on(wsTrainingRoundCancelled, (state, { cancelled }) => {
    const { previousRound } = cancelled;
    const remaining = state.rounds.data.filter(
      (round) => round.roundNumber !== cancelled.roundNumber,
    );
    // The round before is the current one again, reopened: the player's card goes back to their
    // match in it (none left when the very first round was cancelled).
    const current = state.participantCurrentMatch.data;
    const participantView = previousRound
      ? withParticipantMatchFromRound(current, previousRound)
      : current && { ...current, match: null, roundNumber: null, sitOut: false };
    const cancelledMatchIds = new Set(cancelled.cancelledMatchIds);
    return {
      ...state,
      rounds: {
        ...state.rounds,
        data: previousRound ? upsertRound(remaining, previousRound) : remaining,
      },
      currentRound: { data: previousRound, isLoading: false, error: null },
      participantCurrentMatch: { ...state.participantCurrentMatch, data: participantView },
      participantHistory: {
        ...state.participantHistory,
        data: state.participantHistory.data.filter((match) => !cancelledMatchIds.has(match.id)),
      },
    };
  }),
  on(wsTrainingMatchUpdated, (state, { match }) => ({
    ...state,
    rounds: { ...state.rounds, data: state.rounds.data.map((r) => replaceMatchInRound(r, match)) },
    // A match validated by a team-mate or by the admin moves on in my history too.
    participantHistory:
      state.participantCurrentMatch.data &&
      isInMatch(match, state.participantCurrentMatch.data.participant.id)
        ? {
            ...state.participantHistory,
            data: upsertHistoryMatch(state.participantHistory.data, match),
          }
        : state.participantHistory,
    currentRound: {
      ...state.currentRound,
      data: state.currentRound.data ? replaceMatchInRound(state.currentRound.data, match) : null,
    },
    // A score entered by a team-mate or by the admin updates my own card.
    participantCurrentMatch: {
      ...state.participantCurrentMatch,
      data:
        state.participantCurrentMatch.data?.match?.id === match.id
          ? { ...state.participantCurrentMatch.data, match }
          : state.participantCurrentMatch.data,
    },
  })),
  on(wsTrainingLeaderboardUpdated, (state, { leaderboard }) => ({
    ...state,
    leaderboard: { data: leaderboard, isLoading: false, error: null },
  })),
  on(wsTrainingClubLeaderboardUpdated, (state, { clubLeaderboard }) => ({
    ...state,
    clubLeaderboard: { data: clubLeaderboard, isLoading: false, error: null },
  })),

  // Full reset: the training changes (admin logout, creation, a player arriving). Whatever stays in
  // memory belongs to the previous one and has no business there.
  on(resetTraining, (state) => ({
    ...state,
    training: initialTrainingState.training,
    participantCurrentMatch: initialTrainingState.participantCurrentMatch,
    participantHistory: initialTrainingState.participantHistory,
    sessions: initialTrainingState.sessions,
    currentSession: initialTrainingState.currentSession,
    previousSessionSettings: initialTrainingState.previousSessionSettings,
    rounds: initialTrainingState.rounds,
    currentRound: initialTrainingState.currentRound,
    leaderboard: initialTrainingState.leaderboard,
    clubLeaderboard: initialTrainingState.clubLeaderboard,
    clubRanking: initialTrainingState.clubRanking,
    memberStats: initialTrainingState.memberStats,
    memberStatsLive: false,
    memberStatsErrorStatus: null,
    ownStatsSeasonId: null,
    manageSeason: initialTrainingState.manageSeason,
    lastCheckedInParticipant: null,
  })),

  // ---------------- Stats ----------------
  // The data on screen stays while another season loads: the page keeps showing the previous one.
  on(loadClubRanking, (state) => ({
    ...state,
    clubRanking: { ...state.clubRanking, isLoading: true, error: null },
  })),
  // The ranking on screen may be another club's (a previous sign-in): only a season switch keeps it.
  on(loadClubMemberRanking, (state, { seasonId }) => ({
    ...state,
    clubRanking: {
      data: seasonId ? state.clubRanking.data : null,
      isLoading: true,
      error: null,
    },
  })),
  on(loadClubRankingSuccess, (state, { ranking }) => ({
    ...state,
    clubRanking: { data: ranking, isLoading: false, error: null },
  })),
  on(loadClubRankingFailure, (state, { error }) => ({
    ...state,
    clubRanking: { ...state.clubRanking, isLoading: false, error },
  })),
  // Another member's statistics are not shown while those of the member picked load.
  on(loadMemberStats, (state, { memberId }) => ({
    ...state,
    memberStatsErrorStatus: null,
    memberStats: {
      data: state.memberStats.data?.memberId === memberId ? state.memberStats.data : null,
      isLoading: true,
      error: null,
    },
  })),
  // The member is unknown before the answer: a first load starts empty (the stats in memory may be
  // another member's, seen by the admin), a change of period or a refresh of the same participant
  // keeps the player's own on screen (« Ma saison » does not blink at every end of round).
  on(loadOwnStats, loadClubMemberStats, (state, request) => ({
    ...state,
    memberStatsErrorStatus: null,
    memberStatsLive: false,
    ownStatsSeasonId: request.seasonId ?? null,
    memberStats: {
      data:
        request.seasonId || ('refresh' in request && request.refresh)
          ? state.memberStats.data
          : null,
      isLoading: true,
      error: null,
    },
  })),
  on(loadOwnStatsUnavailable, (state) => ({
    ...state,
    memberStats: { data: null, isLoading: false, error: null },
  })),
  on(loadMemberStatsSuccess, (state, { stats, live }) => ({
    ...state,
    memberStats: { data: stats, isLoading: false, error: null },
    memberStatsLive: live,
  })),
  on(loadMemberStatsFailure, (state, { error, status }) => ({
    ...state,
    memberStatsErrorStatus: status,
    memberStats: { ...state.memberStats, isLoading: false, error },
  })),
  on(createSeason, updateSeason, deleteSeason, (state) => ({
    ...state,
    manageSeason: { data: null, isLoading: true, error: null },
  })),
  on(manageSeasonSuccess, (state) => ({
    ...state,
    manageSeason: { data: null, isLoading: false, error: null },
  })),
  on(manageSeasonFailure, (state, { error }) => ({
    ...state,
    manageSeason: { data: null, isLoading: false, error },
  })),

  // The switch flips at once; the failure puts it back.
  on(setSessionCountsInStats, (state, { sessionCode, countsInStats }) => ({
    ...state,
    sessions: withCountsInStats(state.sessions, sessionCode, countsInStats),
  })),
  on(setSessionCountsInStatsFailure, (state, { sessionCode, previous }) => ({
    ...state,
    sessions: withCountsInStats(state.sessions, sessionCode, previous),
  })),

  on(disconnectTrainingAdministrator, (state) => ({
    ...state,
    adminInformations: null,
  })),
);

function withCountsInStats(
  sessions: TrainingState['sessions'],
  sessionCode: string,
  countsInStats: boolean,
): TrainingState['sessions'] {
  return {
    ...sessions,
    data:
      sessions.data?.map((session) =>
        session.code === sessionCode ? { ...session, countsInStats } : session,
      ) ?? null,
  };
}

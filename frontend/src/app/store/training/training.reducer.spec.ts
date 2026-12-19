import { describe, expect, it } from 'vitest';
import { updateLocalStorageData } from '../app-config/app-config.actions';
import {
  STORAGE_TRAINING_CLUB_CODE_KEY,
  STORAGE_TRAINING_GUEST_CODE_KEY,
  STORAGE_TRAINING_GUEST_SESSION_CODE_KEY,
  STORAGE_TRAINING_MEMBER_CODE_KEY,
} from '../app-config/app-config.effects';
import {
  forgetTrainingClubAccess,
  forgetTrainingGuestAccess,
  forgetTrainingParticipantCodes,
  loadTrainingClubView,
  loadMoreTrainingClubSessions,
  loadMoreTrainingClubSessionsFailure,
  loadMoreTrainingClubSessionsSuccess,
  loadTrainingClubViewFailure,
  loadTrainingClubViewSuccess,
  loadTrainingParticipantCurrentMatchFailure,
  loadTrainingParticipantCurrentMatchSuccess,
  loadTrainingParticipantHistorySuccess,
  resetTraining,
} from './training.actions';
import {
  resyncPending,
  wsTrainingClubLeaderboardUpdated,
  wsTrainingMatchUpdated,
  wsTrainingRoundCancelled,
  wsTrainingRoundGenerated,
  wsTrainingSessionUpdated,
} from '../realtime/realtime.actions';
import {
  checkinTrainingParticipant,
  checkinTrainingParticipantSuccess,
  closeTrainingSessionFailure,
  closeTrainingSessionSuccess,
  connectTrainingSessionAdministrator,
  createTrainingSessionSuccess,
  loadTrainingClubLeaderboard,
  loadTrainingClubLeaderboardFailure,
  loadTrainingClubLeaderboardSuccess,
  spectateTrainingSession,
} from './training.session.actions';
import { generateTrainingRoundSuccess } from './training.round.actions';
import {
  regenerateTrainingMemberCode,
  regenerateTrainingMemberCodeSuccess,
  renameTrainingMemberSuccess,
  setTrainingAdminMemberSuccess,
} from './training.admin.actions';
import {
  AdminTrainingDto,
  TrainingCurrentMatchDto,
  TrainingMatchDto,
  TrainingParticipantAdminDto,
  TrainingRoundDto,
  TrainingClubRankingDto,
  TrainingClubViewDto,
  TrainingMemberStatsDto,
  TrainingSessionAdminDto,
} from './training.models';
import { initialTrainingState, trainingReducer } from './training.reducer';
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
} from './training.stats.actions';
import { updateTrainingScoreFailure } from './training.match.actions';

function buildSession(participants: TrainingParticipantAdminDto[]): TrainingSessionAdminDto {
  return {
    id: 's1',
    code: '1234',
    name: null,
    trainingCode: 'CLUB-1',
    date: '2026-01-01T18:00:00.000Z',
    status: 'OPEN',
    playersPerTeam: 2,
    allowedTeamSizes: [1, 2],
    preferTargetTeamSize: false,
    plateCount: 4,
    teamComposition: 'RANDOM',
    avoidSamePartnerConsecutive: true,
    avoidSameOpponentConsecutive: true,
    pointsPerGame: 13,
    createdAt: '2026-01-01T18:00:00.000Z',
    participants,
    teams: [],
  };
}

const JEAN: TrainingParticipantAdminDto = {
  id: 'p1',
  name: 'Jean Dubois',
  code: '4821',
  status: 'PRESENT',
  memberId: 'member-1',
};

describe('trainingReducer', () => {
  describe('check-in', () => {
    it('désigne le participant inscrit pour que son code lui soit transmis', () => {
      const before = {
        ...initialTrainingState,
        currentSession: { data: buildSession([]), isLoading: false, error: null },
      };

      const state = trainingReducer(
        before,
        checkinTrainingParticipantSuccess({ session: buildSession([JEAN]) }),
      );

      expect(state.lastCheckedInParticipant).toEqual(JEAN);
    });

    // The returning member takes their row back: no new id appears, it is the switch from "left" to
    // "present" that signals the check-in.
    it('désigne aussi le membre qui revient en cours de séance', () => {
      const before = {
        ...initialTrainingState,
        currentSession: {
          data: buildSession([{ ...JEAN, status: 'LEFT' as const }]),
          isLoading: false,
          error: null,
        },
      };

      const state = trainingReducer(
        before,
        checkinTrainingParticipantSuccess({ session: buildSession([JEAN]) }),
      );

      expect(state.lastCheckedInParticipant).toEqual(JEAN);
    });

    // The websocket broadcast of the newcomer usually lands before the HTTP answer: the newcomer is
    // found against the participants of the moment the check-in was sent.
    it('désigne le participant même quand le websocket arrive avant la réponse', () => {
      const before = {
        ...initialTrainingState,
        currentSession: { data: buildSession([]), isLoading: false, error: null },
      };

      const sent = trainingReducer(
        before,
        checkinTrainingParticipant({ sessionCode: 'S', name: 'Jean' }),
      );
      const broadcast = trainingReducer(
        sent,
        wsTrainingSessionUpdated({ session: buildSession([JEAN]) }),
      );
      const state = trainingReducer(
        broadcast,
        checkinTrainingParticipantSuccess({ session: buildSession([JEAN]) }),
      );

      expect(state.lastCheckedInParticipant).toEqual(JEAN);
      expect(state.checkinBaseline).toBeNull();
    });

    it('ne désigne personne quand la séance revient inchangée', () => {
      const before = {
        ...initialTrainingState,
        currentSession: { data: buildSession([JEAN]), isLoading: false, error: null },
      };

      const state = trainingReducer(
        before,
        checkinTrainingParticipantSuccess({ session: buildSession([JEAN]) }),
      );

      expect(state.lastCheckedInParticipant).toBeNull();
    });
  });

  // Switching training must leave nothing of the previous one: sessions, rounds and leaderboard
  // belong to the one being left.
  it('vide les données de séance à la réinitialisation', () => {
    const before = {
      ...initialTrainingState,
      currentSession: { data: buildSession([JEAN]), isLoading: false, error: null },
      leaderboard: {
        data: [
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
        isLoading: false,
        error: null,
      },
    };

    const state = trainingReducer(before, resetTraining());

    expect(state.currentSession.data).toBeNull();
    expect(state.leaderboard.data).toEqual([]);
    expect(state.rounds.data).toEqual([]);
  });

  describe('verrou de saisie pendant la resynchronisation', () => {
    it('verrouille la saisie dès que la resynchronisation est signalée', () => {
      const state = trainingReducer(initialTrainingState, resyncPending());
      expect(state.participantAwaitingResync).toBe(true);
    });

    it('déverrouille une fois le match du joueur rechargé', () => {
      const locked = trainingReducer(initialTrainingState, resyncPending());
      const state = trainingReducer(
        locked,
        loadTrainingParticipantCurrentMatchSuccess({
          sessionCode: '1234',
          participantCode: '4821',
          currentMatch: { participant: { id: 'p1', name: 'Jean' } } as TrainingCurrentMatchDto,
        }),
      );
      expect(state.participantAwaitingResync).toBe(false);
    });

    it("efface l'erreur d'envoi du score une fois le match rechargé", () => {
      const failed = trainingReducer(
        initialTrainingState,
        updateTrainingScoreFailure({ error: 'Connexion au serveur impossible.' }),
      );
      const state = trainingReducer(
        failed,
        loadTrainingParticipantCurrentMatchSuccess({
          sessionCode: '1234',
          participantCode: '4821',
          currentMatch: { participant: { id: 'p1', name: 'Jean' } } as TrainingCurrentMatchDto,
        }),
      );
      expect(state.requestStatus.updateScore.error).toBeNull();
    });

    it('garde la saisie verrouillée quand le rechargement échoue : le score peut être périmé', () => {
      const locked = trainingReducer(initialTrainingState, resyncPending());
      const state = trainingReducer(
        locked,
        loadTrainingParticipantCurrentMatchFailure({ error: 'Connexion au serveur impossible.' }),
      );
      expect(state.participantAwaitingResync).toBe(true);
    });

    it('ne verrouille rien quand un chargement échoue hors resynchronisation', () => {
      const state = trainingReducer(
        initialTrainingState,
        loadTrainingParticipantCurrentMatchFailure({ error: 'Connexion au serveur impossible.' }),
      );
      expect(state.participantAwaitingResync).toBe(false);
    });
  });

  describe('codes du joueur', () => {
    it('les retient quand la séance accepte le joueur', () => {
      const state = trainingReducer(
        initialTrainingState,
        loadTrainingParticipantCurrentMatchSuccess({
          sessionCode: '1234',
          participantCode: '4821',
          currentMatch: {} as TrainingCurrentMatchDto,
        }),
      );

      expect(state.participantInformations).toEqual({
        sessionCode: '1234',
        participantCode: '4821',
      });
    });

    it('les oublie quand le serveur les a refusés', () => {
      const before = {
        ...initialTrainingState,
        participantInformations: { sessionCode: '1234', participantCode: '4821' },
      };

      const state = trainingReducer(before, forgetTrainingParticipantCodes());

      expect(state.participantInformations).toBeNull();
    });
  });

  describe('renommage et admin joueur enregistrés ensemble', () => {
    const before: AdminTrainingDto = {
      id: 't1',
      code: 'CLUB-1',
      name: 'Club du jeudi',
      createdAt: '2026-01-01T18:00:00.000Z',
      members: [{ id: 'm1', name: 'Mathieu', code: '1111' }],
      adminMemberId: null,
    };
    // Each response was built by the server before the other request was saved.
    const renamed = renameTrainingMemberSuccess({
      training: { ...before, members: [{ id: 'm1', name: 'Mathieu A.', code: '1111' }] },
    });
    const adminSet = setTrainingAdminMemberSuccess({
      training: { ...before, adminMemberId: 'm1' },
    });
    const loaded = {
      ...initialTrainingState,
      training: { ...initialTrainingState.training, data: before },
    };

    it('garde les deux quand le renommage répond en dernier', () => {
      const state = [adminSet, renamed].reduce(trainingReducer, loaded);

      expect(state.training.data?.adminMemberId).toBe('m1');
      expect(state.training.data?.members[0].name).toBe('Mathieu A.');
    });

    it('garde les deux quand l’admin joueur répond en dernier', () => {
      const state = [renamed, adminSet].reduce(trainingReducer, loaded);

      expect(state.training.data?.adminMemberId).toBe('m1');
      expect(state.training.data?.members[0].name).toBe('Mathieu A.');
    });
  });

  describe('member code regeneration', () => {
    const before: AdminTrainingDto = {
      id: 't1',
      code: 'CLUB-1',
      name: 'Club du jeudi',
      createdAt: '2026-01-01T18:00:00.000Z',
      members: [
        { id: 'm1', name: 'Mathieu', code: '1111' },
        { id: 'm2', name: 'Lucie', code: '3333' },
      ],
      adminMemberId: 'm1',
    };
    const loaded = {
      ...initialTrainingState,
      training: { ...initialTrainingState.training, data: before },
    };

    it('replaces the regenerated member only and clears the loading', () => {
      const state = [
        regenerateTrainingMemberCode({ code: 'CLUB-1', memberId: 'm1' }),
        regenerateTrainingMemberCodeSuccess({
          member: { id: 'm1', name: 'Mathieu', code: '2222' },
        }),
      ].reduce(trainingReducer, loaded);

      expect(state.training.data?.members).toEqual([
        { id: 'm1', name: 'Mathieu', code: '2222' },
        { id: 'm2', name: 'Lucie', code: '3333' },
      ]);
      expect(state.training.data?.adminMemberId).toBe('m1');
      expect(state.requestStatus.regenerateMemberCode).toEqual({ isLoading: false, error: null });
    });
  });

  describe('historique du joueur en temps réel', () => {
    function buildMatch(id: string, overrides: Partial<TrainingMatchDto> = {}): TrainingMatchDto {
      return {
        id,
        status: 'PENDING',
        teamA: {
          id: `${id}-a`,
          kind: 'EPHEMERAL',
          members: [
            { id: 'pA', name: 'A' },
            { id: 'pB', name: 'B' },
          ],
        },
        teamB: {
          id: `${id}-b`,
          kind: 'EPHEMERAL',
          members: [
            { id: 'pD', name: 'D' },
            { id: 'pE', name: 'E' },
          ],
        },
        isBye: false,
        scoreA: 0,
        scoreB: 0,
        ...overrides,
      };
    }

    // Player B opened the page during round 1, while their match was still pending.
    function playerBState(match: TrainingMatchDto) {
      const loaded = trainingReducer(
        initialTrainingState,
        loadTrainingParticipantCurrentMatchSuccess({
          sessionCode: '123456',
          participantCode: '1111',
          currentMatch: {
            participant: { id: 'pB', name: 'B', memberId: null },
            match,
            roundNumber: 1,
            sitOut: false,
          },
        }),
      );
      return trainingReducer(loaded, loadTrainingParticipantHistorySuccess({ history: [match] }));
    }

    it('updates the history when a team-mate validates the match', () => {
      const validated = buildMatch('m1', { status: 'VALIDATED', scoreA: 11, scoreB: 4 });

      const state = trainingReducer(
        playerBState(buildMatch('m1')),
        wsTrainingMatchUpdated({ match: validated }),
      );

      expect(state.participantHistory.data).toEqual([validated]);
    });

    it('adds the match of a newly generated round to the history', () => {
      const first = buildMatch('m1', { status: 'VALIDATED' });
      const second = buildMatch('m2');

      const state = trainingReducer(
        playerBState(first),
        wsTrainingRoundGenerated({
          round: { id: 'r2', roundNumber: 2, status: 'OPEN', matches: [second] },
        }),
      );

      expect(state.participantHistory.data.map((match) => match.id)).toEqual(['m1', 'm2']);
    });

    it('does not duplicate a match already in the history', () => {
      const match = buildMatch('m1');

      const state = trainingReducer(
        playerBState(match),
        wsTrainingRoundGenerated({
          round: { id: 'r1', roundNumber: 1, status: 'OPEN', matches: [match] },
        }),
      );

      expect(state.participantHistory.data).toHaveLength(1);
    });

    it('ignores the matches the player is not part of', () => {
      const initial = buildMatch('m1');
      const other = buildMatch('m3', {
        teamA: { id: 'x', kind: 'EPHEMERAL', members: [{ id: 'pC', name: 'C' }] },
        teamB: { id: 'y', kind: 'EPHEMERAL', members: [{ id: 'pF', name: 'F' }] },
      });

      const state = trainingReducer(
        playerBState(initial),
        wsTrainingMatchUpdated({ match: other }),
      );

      expect(state.participantHistory.data).toEqual([initial]);
    });
  });

  describe('classement du club', () => {
    const entries = [
      {
        memberId: 'M1',
        name: 'Jean',
        wins: 3,
        losses: 1,
        points: 39,
        pointsAgainst: 33,
        goalAverage: 6,
        sessionsPlayed: 1,
      },
    ];

    it('le charge, sans montrer celui lu depuis une autre séance', () => {
      const loaded = trainingReducer(
        initialTrainingState,
        loadTrainingClubLeaderboardSuccess({ clubLeaderboard: entries }),
      );
      const reloading = trainingReducer(loaded, loadTrainingClubLeaderboard({ sessionCode: '1' }));

      expect(loaded.clubLeaderboard.data).toEqual(entries);
      expect(reloading.clubLeaderboard).toEqual({ data: [], isLoading: true, error: null });
    });

    it("garde l'erreur de chargement", () => {
      const state = trainingReducer(
        initialTrainingState,
        loadTrainingClubLeaderboardFailure({ error: 'Séance introuvable.' }),
      );

      expect(state.clubLeaderboard.error).toBe('Séance introuvable.');
    });

    it('le vide quand on change d’entraînement', () => {
      const loaded = trainingReducer(
        initialTrainingState,
        loadTrainingClubLeaderboardSuccess({ clubLeaderboard: entries }),
      );

      expect(trainingReducer(loaded, resetTraining()).clubLeaderboard.data).toEqual([]);
    });

    it('prend celui envoyé par le serveur à la fin d’un round, sans rechargement', () => {
      const state = trainingReducer(
        { ...initialTrainingState, clubLeaderboard: { data: [], isLoading: true, error: 'x' } },
        wsTrainingClubLeaderboardUpdated({ clubLeaderboard: entries }),
      );

      expect(state.clubLeaderboard).toEqual({ data: entries, isLoading: false, error: null });
    });
  });

  describe('spectateur', () => {
    const followed = {
      ...initialTrainingState,
      currentSession: { data: buildSession([]), isLoading: false, error: null },
      rounds: { data: [{ roundNumber: 4 } as TrainingRoundDto], isLoading: false, error: null },
      leaderboard: {
        data: [
          {
            participantId: 'p1',
            name: 'Jean',
            wins: 2,
            losses: 1,
            points: 26,
            pointsAgainst: 22,
            goalAverage: 4,
          },
        ],
        isLoading: false,
        error: null,
      },
    };

    it('ne montre pas sous le code suivi les données d’une autre séance', () => {
      const state = trainingReducer(followed, spectateTrainingSession({ sessionCode: '999999' }));

      expect(state.currentSession.data).toBeNull();
      expect(state.rounds.data).toEqual([]);
      expect(state.leaderboard.data).toEqual([]);
    });

    it('garde les données de la séance suivie, rechargées en place', () => {
      expect(trainingReducer(followed, spectateTrainingSession({ sessionCode: '1234' }))).toBe(
        followed,
      );
    });
  });

  describe('clôture de la séance', () => {
    const openRound = {
      id: 'r1',
      roundNumber: 1,
      status: 'OPEN',
      matches: [],
    } as unknown as TrainingRoundDto;
    const withOpenRound = {
      ...initialTrainingState,
      currentSession: { data: buildSession([]), isLoading: false, error: null },
      rounds: { data: [openRound], isLoading: false, error: null },
      currentRound: { data: openRound, isLoading: false, error: null },
    };
    const closed = { ...buildSession([]), status: 'CLOSED' as const };

    it('marque le round en cours terminé avec la séance', () => {
      const state = trainingReducer(
        withOpenRound,
        closeTrainingSessionSuccess({ session: closed }),
      );

      expect(state.rounds.data[0].status).toBe('CLOSED');
      expect(state.currentRound.data?.status).toBe('CLOSED');
    });

    it('fait de même quand la clôture arrive par le websocket', () => {
      const state = trainingReducer(withOpenRound, wsTrainingSessionUpdated({ session: closed }));

      expect(state.rounds.data[0].status).toBe('CLOSED');
      expect(state.currentRound.data?.status).toBe('CLOSED');
    });

    it('a cancelled session closes its open round like a closed one', () => {
      const cancelled = { ...buildSession([]), status: 'CANCELLED' as const };
      const state = trainingReducer(
        withOpenRound,
        wsTrainingSessionUpdated({ session: cancelled }),
      );

      expect(state.rounds.data[0].status).toBe('CLOSED');
      expect(state.currentRound.data?.status).toBe('CLOSED');
    });

    it('oublie le refus de clôture en changeant de séance', () => {
      const refused = trainingReducer(
        withOpenRound,
        closeTrainingSessionFailure({ error: "Le round 1 n'est pas terminé" }),
      );
      const state = trainingReducer(
        refused,
        connectTrainingSessionAdministrator({ sessionCode: '5678' }),
      );

      expect(state.requestStatus.closeSession.error).toBeNull();
    });
  });

  it('liste la séance créée en premier, comme le serveur', () => {
    const before = {
      ...initialTrainingState,
      sessions: {
        data: [
          {
            code: 'old',
            name: null,
            date: '2026-01-01T18:00:00.000Z',
            status: 'CLOSED' as const,
            participantsCount: 3,
            countsInStats: true,
          },
        ],
        isLoading: false,
        error: null,
      },
    };

    const state = trainingReducer(
      before,
      createTrainingSessionSuccess({ session: buildSession([]) }),
    );

    expect(state.sessions.data.map((session) => session.code)).toEqual(['1234', 'old']);
  });

  it('lists a generated round once, whether the broadcast arrives before or after the response', () => {
    const round = { id: 'r1', roundNumber: 1, status: 'OPEN', matches: [] } as TrainingRoundDto;

    const broadcastFirst = [
      wsTrainingRoundGenerated({ round }),
      generateTrainingRoundSuccess({ round }),
    ].reduce(trainingReducer, initialTrainingState);
    const responseFirst = [
      generateTrainingRoundSuccess({ round }),
      wsTrainingRoundGenerated({ round }),
    ].reduce(trainingReducer, initialTrainingState);

    expect(broadcastFirst.rounds.data).toEqual([round]);
    expect(responseFirst.rounds.data).toEqual([round]);
    expect(responseFirst.requestStatus.generateRound.isLoading).toBe(false);
  });

  describe('a cancelled round', () => {
    const first = {
      id: 'r1',
      roundNumber: 1,
      status: 'CLOSED',
      matches: [],
    } as TrainingRoundDto;
    const second = {
      id: 'r2',
      roundNumber: 2,
      status: 'OPEN',
      matches: [],
    } as TrainingRoundDto;

    it('leaves the list and gives the current round back to the reopened one', () => {
      const generated = [first, second].reduce(
        (state, round) => trainingReducer(state, wsTrainingRoundGenerated({ round })),
        initialTrainingState,
      );
      const reopened = { ...first, status: 'OPEN' } as TrainingRoundDto;

      const state = trainingReducer(
        generated,
        wsTrainingRoundCancelled({
          cancelled: { roundNumber: 2, cancelledMatchIds: [], previousRound: reopened },
        }),
      );

      expect(state.rounds.data).toEqual([reopened]);
      expect(state.currentRound.data).toEqual(reopened);
    });

    it('leaves no round when the first one is cancelled', () => {
      const generated = trainingReducer(
        initialTrainingState,
        wsTrainingRoundGenerated({ round: { ...first, status: 'OPEN' } }),
      );

      const state = trainingReducer(
        generated,
        wsTrainingRoundCancelled({
          cancelled: { roundNumber: 1, cancelledMatchIds: [], previousRound: null },
        }),
      );

      expect(state.rounds.data).toEqual([]);
      expect(state.currentRound.data).toBeNull();
    });
  });

  describe('training stats', () => {
    const ranking = {
      seasons: [],
      seasonId: 'all',
      sessionCount: 8,
      lastSessionDate: '2026-10-21',
      entries: [],
    } as TrainingClubRankingDto;
    const stats = { memberId: 'member-1', name: 'Jean' } as TrainingMemberStatsDto;

    it('loads the club ranking', () => {
      const loading = trainingReducer(initialTrainingState, loadClubRanking({ seasonId: 'all' }));
      const loaded = trainingReducer(loading, loadClubRankingSuccess({ ranking }));

      expect(loading.clubRanking.isLoading).toBe(true);
      expect(loaded.clubRanking).toEqual({ data: ranking, isLoading: false, error: null });
    });

    it('keeps the club ranking loading error', () => {
      const loading = trainingReducer(initialTrainingState, loadClubRanking({}));
      const failed = trainingReducer(loading, loadClubRankingFailure({ error: 'Mot de passe' }));

      expect(failed.clubRanking).toEqual({ data: null, isLoading: false, error: 'Mot de passe' });
    });

    it('loads the member stats, from the admin or from the player', () => {
      const adminLoading = trainingReducer(
        initialTrainingState,
        loadMemberStats({ memberId: 'member-1' }),
      );
      const playerLoading = trainingReducer(
        initialTrainingState,
        loadOwnStats({ sessionCode: '123456', participantCode: '1111' }),
      );
      const loaded = trainingReducer(adminLoading, loadMemberStatsSuccess({ stats, live: false }));

      expect(adminLoading.memberStats.isLoading).toBe(true);
      expect(playerLoading.memberStats.isLoading).toBe(true);
      expect(loaded.memberStats).toEqual({ data: stats, isLoading: false, error: null });
    });

    it('does not show another member while the member picked loads', () => {
      const loaded = trainingReducer(
        initialTrainingState,
        loadMemberStatsSuccess({ stats, live: false }),
      );

      expect(
        trainingReducer(loaded, loadMemberStats({ memberId: 'member-2' })).memberStats.data,
      ).toBeNull();
      expect(
        trainingReducer(loaded, loadMemberStats({ memberId: 'member-1', seasonId: 'all' }))
          .memberStats.data,
      ).toEqual(stats);
    });

    it('does not show the stats of someone else while the player own stats load', () => {
      const loaded = trainingReducer(
        initialTrainingState,
        loadMemberStatsSuccess({ stats, live: false }),
      );
      const codes = { sessionCode: '123456', participantCode: '1111' };

      expect(trainingReducer(loaded, loadOwnStats(codes)).memberStats.data).toBeNull();
      expect(
        trainingReducer(loaded, loadOwnStats({ ...codes, seasonId: 'all' })).memberStats.data,
      ).toEqual(stats);
    });

    it('keeps the player own stats on screen while they refresh (end of round, resync)', () => {
      const loaded = trainingReducer(
        initialTrainingState,
        loadMemberStatsSuccess({ stats, live: false }),
      );
      const codes = { sessionCode: '123456', participantCode: '1111' };

      const refreshing = trainingReducer(loaded, loadOwnStats({ ...codes, refresh: true }));

      expect(refreshing.memberStats.data).toEqual(stats);
      expect(refreshing.memberStats.isLoading).toBe(true);
    });

    it('remembers the season the player picked last for their own stats', () => {
      const codes = { sessionCode: '123456', participantCode: '1111' };
      const first = trainingReducer(initialTrainingState, loadOwnStats(codes));
      const picked = trainingReducer(first, loadOwnStats({ ...codes, seasonId: 'all' }));

      expect(initialTrainingState.ownStatsSeasonId).toBeNull();
      expect(first.ownStatsSeasonId).toBeNull();
      expect(picked.ownStatsSeasonId).toBe('all');
      expect(trainingReducer(picked, loadOwnStats(codes)).ownStatsSeasonId).toBeNull();
      expect(trainingReducer(picked, resetTraining()).ownStatsSeasonId).toBeNull();
    });

    it('ends the player own stats loading without an error when they have none', () => {
      const loading = trainingReducer(
        initialTrainingState,
        loadOwnStats({ sessionCode: '123456', participantCode: '1111' }),
      );

      expect(trainingReducer(loading, loadOwnStatsUnavailable()).memberStats).toEqual({
        data: null,
        isLoading: false,
        error: null,
      });
    });

    it('remembers whether the stats on screen come from a live refresh', () => {
      const codes = { sessionCode: '123456', participantCode: '1111' };
      const live = trainingReducer(
        trainingReducer(initialTrainingState, loadOwnStats({ ...codes, live: true })),
        loadMemberStatsSuccess({ stats, live: true }),
      );

      expect(live.memberStatsLive).toBe(true);
      expect(
        trainingReducer(live, loadMemberStatsSuccess({ stats, live: false })).memberStatsLive,
      ).toBe(false);
      expect(trainingReducer(live, loadOwnStats(codes)).memberStatsLive).toBe(false);
    });

    it('keeps the member stats loading error', () => {
      const loading = trainingReducer(initialTrainingState, loadMemberStats({ memberId: 'x' }));
      const failed = trainingReducer(
        loading,
        loadMemberStatsFailure({ error: 'Membre introuvable.', status: 404 }),
      );

      expect(failed.memberStats).toEqual({
        data: null,
        isLoading: false,
        error: 'Membre introuvable.',
      });
      expect(failed.memberStatsErrorStatus).toBe(404);
      expect(
        trainingReducer(failed, loadMemberStats({ memberId: 'x' })).memberStatsErrorStatus,
      ).toBe(null);
    });

    it('tracks the season management call', () => {
      const loading = trainingReducer(
        initialTrainingState,
        createSeason({ input: { name: 'Hiver', startsOn: '2026-12-01', endsOn: '2027-02-28' } }),
      );
      const failed = trainingReducer(loading, manageSeasonFailure({ error: 'Conflit' }));
      const done = trainingReducer(
        trainingReducer(initialTrainingState, deleteSeason({ seasonId: 'u1' })),
        manageSeasonSuccess({ seasons: [] }),
      );

      expect(loading.manageSeason.isLoading).toBe(true);
      expect(failed.manageSeason).toEqual({ data: null, isLoading: false, error: 'Conflit' });
      expect(done.manageSeason).toEqual({ data: null, isLoading: false, error: null });
    });

    describe('switch counting a session in the stats', () => {
      const withSessions = {
        ...initialTrainingState,
        sessions: {
          data: [
            { code: 'A', countsInStats: true },
            { code: 'B', countsInStats: true },
          ],
          isLoading: false,
          error: null,
        },
      } as unknown as typeof initialTrainingState;

      it('flips the session at once', () => {
        const next = trainingReducer(
          withSessions,
          setSessionCountsInStats({ sessionCode: 'A', countsInStats: false }),
        );

        expect(next.sessions.data?.map((session) => session.countsInStats)).toEqual([false, true]);
      });

      it('puts the previous value back when the request fails', () => {
        const flipped = trainingReducer(
          withSessions,
          setSessionCountsInStats({ sessionCode: 'A', countsInStats: false }),
        );

        const next = trainingReducer(
          flipped,
          setSessionCountsInStatsFailure({ sessionCode: 'A', previous: true, error: 'x' }),
        );

        expect(next.sessions.data?.map((session) => session.countsInStats)).toEqual([true, true]);
      });
    });

    it('forgets the stats when the training changes', () => {
      const loaded = trainingReducer(
        trainingReducer(initialTrainingState, loadClubRankingSuccess({ ranking })),
        loadMemberStatsSuccess({ stats, live: false }),
      );
      const reset = trainingReducer(loaded, resetTraining());

      expect(reset.clubRanking.data).toBeNull();
      expect(reset.memberStats.data).toBeNull();
    });
  });

  describe('club member ranking', () => {
    const shown = {
      ...initialTrainingState,
      clubRanking: {
        data: { seasonId: 'a', entries: [] } as unknown as TrainingClubRankingDto,
        isLoading: false,
        error: null,
      },
    };

    it('forgets the ranking in memory on a first load, which may be another club', () => {
      const state = trainingReducer(
        shown,
        loadClubMemberRanking({ clubCode: 'PALET-LYON', memberCode: '6195' }),
      );

      expect(state.clubRanking).toEqual({ data: null, isLoading: true, error: null });
    });

    it('keeps the ranking on screen while another season loads', () => {
      const state = trainingReducer(
        shown,
        loadClubMemberRanking({ clubCode: 'PALET-LYON', memberCode: '6195', seasonId: 'all' }),
      );

      expect(state.clubRanking.data).toBe(shown.clubRanking.data);
      expect(state.clubRanking.isLoading).toBe(true);
    });
  });

  describe('club view', () => {
    const view: TrainingClubViewDto = {
      clubName: 'Palet Lyon',
      memberId: 'm1',
      memberName: 'Jean',
      sessions: [],
      pastTotal: 0,
      focusSession: null,
    };

    it('starts loading and clears the previous error', () => {
      const before = {
        ...initialTrainingState,
        clubView: { data: null, isLoading: false, error: 'boom' },
      };

      const state = trainingReducer(
        before,
        loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '6195' }),
      );

      expect(state.clubView.isLoading).toBe(true);
      expect(state.clubView.error).toBeNull();
    });

    it('stores the view and remembers the access', () => {
      const state = trainingReducer(
        initialTrainingState,
        loadTrainingClubViewSuccess({ clubCode: 'PALET-LYON', memberCode: '6195', view }),
      );

      expect(state.clubView).toEqual({ data: view, isLoading: false, error: null });
      expect(state.clubInformations).toEqual({ clubCode: 'PALET-LYON', memberCode: '6195' });
    });

    it('remembers whom and when the view was loaded for', () => {
      const state = trainingReducer(
        initialTrainingState,
        loadTrainingClubViewSuccess({
          clubCode: 'PALET-LYON',
          memberCode: '6195',
          view,
          loadedAt: 1000,
        }),
      );

      expect(state.clubViewOwner).toEqual({
        clubCode: 'PALET-LYON',
        memberCode: '6195',
        loadedAt: 1000,
      });
    });

    describe('next page of past sessions', () => {
      const line = (code: string): TrainingClubViewDto['sessions'][number] => ({
        code,
        name: null,
        date: '2026-12-01T18:00:00.000Z',
        status: 'CLOSED',
        participantsCount: 4,
        participated: false,
        participantCode: null,
        result: null,
      });
      const first: TrainingClubViewDto = {
        ...view,
        sessions: [line('A'), line('B')],
        pastTotal: 4,
      };
      const loaded = trainingReducer(
        initialTrainingState,
        loadTrainingClubViewSuccess({
          clubCode: 'PALET-LYON',
          memberCode: '6195',
          view: first,
          loadedAt: 1,
        }),
      );

      it('flags the loading and clears the previous error', () => {
        const failed = trainingReducer(loaded, loadMoreTrainingClubSessionsFailure({ error: 'x' }));

        const state = trainingReducer(
          failed,
          loadMoreTrainingClubSessions({ clubCode: 'PALET-LYON', memberCode: '6195' }),
        );

        expect(state.clubViewMoreLoading).toBe(true);
        expect(state.clubViewMoreError).toBeNull();
      });

      it('appends the page, skips a session already loaded and updates the total', () => {
        const state = trainingReducer(
          loaded,
          loadMoreTrainingClubSessionsSuccess({
            clubCode: 'PALET-LYON',
            memberCode: '6195',
            view: { ...view, sessions: [line('B'), line('C')], pastTotal: 5 },
          }),
        );

        expect(state.clubView.data?.sessions.map((session) => session.code)).toEqual([
          'A',
          'B',
          'C',
        ]);
        expect(state.clubView.data?.pastTotal).toBe(5);
        expect(state.clubViewMoreLoading).toBe(false);
      });

      it('drops a page that belongs to another sign-in', () => {
        const state = trainingReducer(
          loaded,
          loadMoreTrainingClubSessionsSuccess({
            clubCode: 'PALET-LYON',
            memberCode: '0001',
            view: { ...view, sessions: [line('C')], pastTotal: 5 },
          }),
        );

        expect(state.clubView.data).toBe(first);
      });

      it('keeps the list and records the error on failure', () => {
        const state = trainingReducer(
          loaded,
          loadMoreTrainingClubSessionsFailure({ error: 'boom' }),
        );

        expect(state.clubView.data).toBe(first);
        expect(state.clubViewMoreError).toBe('boom');
        expect(state.clubViewMoreLoading).toBe(false);
      });
    });

    it('keeps the HTTP status of a failure, and forgets it on the next load', () => {
      const loaded = trainingReducer(
        initialTrainingState,
        loadTrainingClubViewSuccess({ clubCode: 'PALET-LYON', memberCode: '6195', view }),
      );

      const failed = trainingReducer(
        loaded,
        loadTrainingClubViewFailure({ error: 'refused', status: 404 }),
      );
      expect(failed.clubViewErrorStatus).toBe(404);
      expect(failed.clubViewOwner).toBeNull();

      const reloading = trainingReducer(
        failed,
        loadTrainingClubView({ clubCode: 'PALET-LYON', memberCode: '6195' }),
      );
      expect(reloading.clubViewErrorStatus).toBeNull();
    });

    it('stores the error and empties the view on failure', () => {
      const before = {
        ...initialTrainingState,
        clubView: { data: view, isLoading: true, error: null },
      };

      const state = trainingReducer(before, loadTrainingClubViewFailure({ error: 'refused' }));

      expect(state.clubView).toEqual({ data: null, isLoading: false, error: 'refused' });
    });

    it('forgets the access refused by the server', () => {
      const before = {
        ...initialTrainingState,
        clubInformations: { clubCode: 'PALET-LYON', memberCode: '6195' },
      };

      expect(trainingReducer(before, forgetTrainingClubAccess()).clubInformations).toBeNull();
    });

    it('hydrates the saved access from the local storage', () => {
      const state = trainingReducer(
        initialTrainingState,
        updateLocalStorageData({
          data: {
            [STORAGE_TRAINING_CLUB_CODE_KEY]: 'PALET-LYON',
            [STORAGE_TRAINING_MEMBER_CODE_KEY]: '6195',
          },
        }),
      );

      expect(state.clubInformations).toEqual({ clubCode: 'PALET-LYON', memberCode: '6195' });
    });

    it('hydrates the saved guest codes from the local storage, and forgets them on demand', () => {
      const state = trainingReducer(
        initialTrainingState,
        updateLocalStorageData({
          data: {
            [STORAGE_TRAINING_GUEST_SESSION_CODE_KEY]: '123456',
            [STORAGE_TRAINING_GUEST_CODE_KEY]: '2260',
          },
        }),
      );

      expect(state.guestInformations).toEqual({ sessionCode: '123456', participantCode: '2260' });
      expect(trainingReducer(state, forgetTrainingGuestAccess()).guestInformations).toBeNull();
    });

    it('loads the club member statistics like the player own ones', () => {
      const state = trainingReducer(
        initialTrainingState,
        loadClubMemberStats({ clubCode: 'PALET-LYON', memberCode: '6195', seasonId: 'all' }),
      );

      expect(state.memberStats.isLoading).toBe(true);
      expect(state.ownStatsSeasonId).toBe('all');
    });
  });
});

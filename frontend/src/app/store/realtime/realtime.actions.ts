import { TeamRostersDto } from 'src/app/models/team-roster.model';
import { createAction, props } from '@ngrx/store';
import { MatchesSessionDto, SessionCancelledDto } from 'src/app/models/matches-session.model';
import { MatchHistoryDto, PlayerMatchDto } from 'src/app/models/player-match.model';
import { GlobalRankingEntry } from 'src/app/models/global-ranking.model';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';
import { SpectatorTeamDto } from 'src/app/store/spectator/spectator.models';
import {
  TrainingClubLeaderboardEntryDto,
  TrainingLeaderboardEntryDto,
  TrainingMatchDto,
  TrainingRoundCancelledDto,
  TrainingRoundDto,
  TrainingSessionAdminDto,
  TrainingSessionPublicDto,
} from 'src/app/store/training/training.models';

export const wsMatchUpdated = createAction(
  '[WS] Match Updated',
  props<{ match: PlayerMatchDto }>(),
);

export const wsSessionUpdated = createAction(
  '[WS] Session Updated',
  props<{ session: MatchesSessionDto }>(),
);

/** The admin cancelled the latest round: it is dropped and the one before reopened. */
export const wsSessionCancelled = createAction(
  '[WS] Session Cancelled',
  props<{ cancelled: SessionCancelledDto }>(),
);

export const wsTournamentUpdated = createAction(
  '[WS] Tournament Updated',
  props<{ tournament: TournamentDto }>(),
);

export const wsHistoryUpdated = createAction(
  '[WS] History Updated',
  props<{ history: MatchHistoryDto[] }>(),
);

/** Registered teams changed (names only): the spectator waiting screen lists them. */
export const wsTeamsUpdated = createAction(
  '[WS] Teams Updated',
  props<{ teams: SpectatorTeamDto[] }>(),
);

/** Player names by team changed, or the tournament now shows or hides them. */
export const wsRostersUpdated = createAction('[WS] Rosters Updated', props<TeamRostersDto>());

export const wsRankingUpdated = createAction(
  '[WS] Ranking Updated',
  props<{ ranking: GlobalRankingEntry[] }>(),
);

// --------------------------- Training ---------------------------
// Stream separate from the tournament one: both gateways share event names
// (`session:updated`, `match:updated`) with different payloads.

// The admin room broadcasts the full view, participant codes included; the public room the same
// session without them. Both are applicable as they are to their own recipient.
export const wsTrainingSessionUpdated = createAction(
  '[WS] Training Session Updated',
  props<{ session: TrainingSessionAdminDto | TrainingSessionPublicDto }>(),
);

export const wsTrainingRoundGenerated = createAction(
  '[WS] Training Round Generated',
  props<{ round: TrainingRoundDto }>(),
);

export const wsTrainingRoundCancelled = createAction(
  '[WS] Training Round Cancelled',
  props<{ cancelled: TrainingRoundCancelledDto }>(),
);

export const wsTrainingMatchUpdated = createAction(
  '[WS] Training Match Updated',
  props<{ match: TrainingMatchDto }>(),
);

export const wsTrainingLeaderboardUpdated = createAction(
  '[WS] Training Leaderboard Updated',
  props<{ leaderboard: TrainingLeaderboardEntryDto[] }>(),
);

// Computed once by the server when a round is over (or a finished round corrected).
export const wsTrainingClubLeaderboardUpdated = createAction(
  '[WS] Training Club Leaderboard Updated',
  props<{ clubLeaderboard: TrainingClubLeaderboardEntryDto[] }>(),
);
// ---------------------------------------------------------------------

// Generic signal that the app may have missed updates (websocket reconnected, or the
// tab/app came back to the foreground) and consumers should resync their own data.
export const resyncRequested = createAction('[Realtime] Resync Requested');

// Same trigger as `resyncRequested`, but dispatched right away (the resync itself is debounced):
// until the current match is reloaded, the score on screen may be stale and must not be edited.
export const resyncPending = createAction('[Realtime] Resync Pending');

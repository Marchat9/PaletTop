import { ApiCall, ApiCallStatus } from 'src/app/models/api-call.model';
import { Nullable } from 'src/app/models/nullable.model';

/** `CANCELLED`: called off by the super-admin, the server then refuses every write. */
export type TrainingSessionStatus = 'OPEN' | 'CLOSED' | 'CANCELLED';
/** Who closed a session: its organizer, the automatic job, or the super-admin. */
export type TrainingSessionClosedBy = 'ORGANIZER' | 'AUTO' | 'SUPER_ADMIN';
/**
 * What a forced close does with the unfinished last round: validate its scored matches and drop the
 * unplayed ones, or drop the whole round.
 */
export type PendingMatchesStrategy = 'KEEP_SCORED' | 'DROP_ROUND';
export type TrainingRoundStatus = 'OPEN' | 'CLOSED';
export type TrainingTeamKind = 'FIXED' | 'EPHEMERAL';
export type TrainingParticipantStatus = 'PRESENT' | 'LEFT';
export type TrainingMatchStatus = 'PENDING' | 'ONGOING' | 'ENDED' | 'VALIDATED';
/** At random, or every player with a partner of a nearby level. */
export type TrainingTeamComposition = 'RANDOM' | 'LEARNING';

/** Closed or cancelled: nothing can be played in the session any more. */
export function isSessionFinished(status: TrainingSessionStatus): boolean {
  return status === 'CLOSED' || status === 'CANCELLED';
}

export interface TrainingMemberDto {
  id: string;
  name: string;
  /** Participant code the member keeps for every session of the club. */
  code: string;
}

export interface AdminTrainingDto {
  id: string;
  code: string;
  name: string;
  description?: string;
  createdAt: string;
  members: TrainingMemberDto[];
  // Member who runs the group and also plays: their sessions offer a "play my matches" shortcut.
  adminMemberId: Nullable<string>;
}

export interface TrainingParticipantPublicDto {
  id: string;
  name: string;
  status: TrainingParticipantStatus;
}

export interface TrainingParticipantAdminDto extends TrainingParticipantPublicDto {
  code: string;
  memberId?: string;
}

export interface TrainingTeamMemberSummaryDto {
  id: string;
  name: string;
}

export interface TrainingTeamDto {
  id: string;
  kind: TrainingTeamKind;
  name?: string;
  members: TrainingTeamMemberSummaryDto[];
}

interface TrainingSessionFieldsDto {
  id: string;
  code: string;
  /** Optional label given by the admin; the date stands in when null. */
  name: string | null;
  date: string;
  status: TrainingSessionStatus;
  playersPerTeam: number;
  /** Team sizes that can be used, target size included. */
  allowedTeamSizes: number[];
  /** Keep the target size even if some players rest, or let everyone play. */
  preferTargetTeamSize: boolean;
  /** Simultaneous matches allowed: extra teams wait for the next round. */
  plateCount: number;
  teamComposition: TrainingTeamComposition;
  avoidSamePartnerConsecutive: boolean;
  avoidSameOpponentConsecutive: boolean;
  pointsPerGame: number;
  closedAt?: string;
  createdAt: string;
}

export interface TrainingSessionPublicDto extends TrainingSessionFieldsDto {
  participants: TrainingParticipantPublicDto[];
  teams: TrainingTeamDto[];
}

export interface TrainingSessionAdminDto extends TrainingSessionFieldsDto {
  trainingCode: string;
  participants: TrainingParticipantAdminDto[];
  teams: TrainingTeamDto[];
}

export interface TrainingSessionSummaryDto {
  code: string;
  name: string | null;
  date: string;
  status: TrainingSessionStatus;
  participantsCount: number;
  /** False when the admin left the session out of every season's statistics. */
  countsInStats: boolean;
}

/**
 * Settings of a session to create. Frozen once the session is open: the backend then exposes them
 * only in the detailed view, never in the session summary.
 */
export interface TrainingSessionConfigurationDto {
  name?: string;
  date: Date;
  playersPerTeam: number;
  allowedTeamSizes: number[];
  preferTargetTeamSize: boolean;
  plateCount: number;
  teamComposition: TrainingTeamComposition;
  avoidSamePartnerConsecutive: boolean;
  avoidSameOpponentConsecutive: boolean;
  pointsPerGame: number;
}

export interface TrainingClubViewResultDto {
  played: number;
  wins: number;
  losses: number;
  /** Place of the member in the session leaderboard (ties share it). */
  rank: number;
  /** Number of players ranked in the session. */
  of: number;
}

export interface TrainingClubViewSessionDto {
  code: string;
  name: string | null;
  date: string;
  status: TrainingSessionStatus;
  participantsCount: number;
  participated: boolean;
  /** The member's code in the session; null when they did not take part. */
  participantCode: string | null;
  result: TrainingClubViewResultDto | null;
}

/** What a member sees of their club: its sessions, with their own participation in each. */
export interface TrainingClubViewDto {
  clubName: string;
  memberId: string;
  memberName: string;
  /** Every open session, then the past ones loaded so far (most recent first). */
  sessions: TrainingClubViewSessionDto[];
  /** Past sessions of the club in all, loaded or not. */
  pastTotal: number;
  /** The session asked for with `sessionCode`, even when it is not among `sessions`. */
  focusSession: TrainingClubViewSessionDto | null;
}

/** What a club view request asks besides the codes. */
export interface TrainingClubViewRequest {
  /** Past sessions already loaded: the page asked for starts after them. */
  pastOffset?: number;
  /** A session the answer must carry as `focusSession`. */
  sessionCode?: string;
}

export interface TrainingMatchDto {
  id: string;
  status: TrainingMatchStatus;
  teamA: TrainingTeamDto;
  teamB: TrainingTeamDto | null;
  isBye: boolean;
  /** Plate the match is played on; none for a bye or a round drawn before plates existed. */
  plateNumber?: Nullable<number>;
  scoreA: number;
  scoreB: number;
  startedAt?: string;
  finishedAt?: string;
}

export interface TrainingRoundDto {
  id: string;
  roundNumber: number;
  status: TrainingRoundStatus;
  matches: TrainingMatchDto[];
}

/** What a round cancellation broadcasts: the round to drop and the one that is current again. */
export interface TrainingRoundCancelledDto {
  roundNumber: number;
  /** Matches of the cancelled round, to remove from the players' histories. */
  cancelledMatchIds: string[];
  /** Reopened round; null when the first round was cancelled. */
  previousRound: Nullable<TrainingRoundDto>;
}

/**
 * Identity of the participant, returned only to the one who gave their own code: no public payload
 * carries the codes, so it is the only way for the client to know which of the two sides of the
 * match is theirs.
 */
export interface TrainingParticipantIdentityDto {
  id: string;
  name: string;
  /** Club member behind the participant (null for a guest). */
  memberId: Nullable<string>;
}

/** A score entered by a player. */
export interface TrainingScoreUpdateRequest {
  sessionCode: string;
  matchId: string;
  participantCode: string;
  scoreA: number;
  scoreB: number;
}

export interface TrainingCurrentMatchDto {
  participant: TrainingParticipantIdentityDto;
  match: Nullable<TrainingMatchDto>;
  roundNumber: Nullable<number>;
  sitOut: boolean;
}

/**
 * Session leaderboard, by participant: ranked by wins, then goal average, then points scored. Byes
 * are never counted: a training bye cannot be scored, so it is never validated.
 */
export interface TrainingLeaderboardEntryDto {
  participantId: string;
  name: string;
  wins: number;
  losses: number;
  points: number;
  pointsAgainst: number;
  /** Points scored minus points conceded. */
  goalAverage: number;
}

/**
 * Club leaderboard: the results of each roster member added up over the club's sessions, ranked
 * like a session. Guests are left out.
 */
export interface TrainingClubLeaderboardEntryDto {
  memberId: string;
  name: string;
  wins: number;
  losses: number;
  points: number;
  pointsAgainst: number;
  /** Points scored minus points conceded. */
  goalAverage: number;
  /** Number of the club's sessions in which the member played at least one validated match. */
  sessionsPlayed: number;
}

export interface TrainingSeasonDto {
  /** Start date (`YYYY-MM-DD`) of an automatic season, uuid of a custom one. */
  id: string;
  name: string;
  /** Inclusive start date. */
  from: string;
  /** Exclusive end date. */
  to: string;
  /** True for a custom season, false for an automatic one. */
  manual: boolean;
}

/** Club ranking over one season (or every session), with the seasons to pick from. */
export interface TrainingClubRankingDto {
  /** Most recent first. */
  seasons: TrainingSeasonDto[];
  /** Id of the season ranked, or `all`. */
  seasonId: string;
  /** Sessions of the period with at least one validated match: the ones the ranking adds up. */
  sessionCount: number;
  /** Paris day (`YYYY-MM-DD`) of the latest of those sessions, null when there is none. */
  lastSessionDate: string | null;
  entries: TrainingClubLeaderboardEntryDto[];
}

/** A custom season as the admin writes it (`YYYY-MM-DD` dates, the end included). */
export interface TrainingSeasonInput {
  name: string;
  startsOn: string;
  endsOn: string;
}

export type TrainingBadgeKey =
  'streak' | 'king' | 'assiduous' | 'unbeaten' | 'perfect' | 'duo' | 'social' | 'marathon';

/** -1 below bronze, 0 bronze, 1 silver, 2 gold. */
export type TrainingBadgeTier = -1 | 0 | 1 | 2;

export interface TrainingBadgeDto {
  key: TrainingBadgeKey;
  tier: TrainingBadgeTier;
  /** Raw value the tier is computed from. */
  value: number;
  /** Next threshold to reach, null at gold. */
  next: number | null;
}

/** The member's place in one session of the period. */
export interface TrainingFormPointDto {
  sessionCode: string;
  /** Paris calendar day (`YYYY-MM-DD`). */
  date: string;
  /** Rank in the session leaderboard (ties share it), null when the member was absent. */
  rank: number | null;
  /** Number of players ranked in the session. */
  of: number;
  wins: number;
  losses: number;
}

/** A partner or an opponent the member met often enough. */
export interface TrainingDuoDto {
  memberId: string;
  name: string;
  /** Matches played together (partner) or against each other (opponent). */
  played: number;
  /** The member's wins among those matches. */
  wins: number;
}

/** The member's result in one session they played. */
export interface TrainingSessionLineDto {
  sessionCode: string;
  /** Paris calendar day (`YYYY-MM-DD`). */
  date: string;
  played: number;
  wins: number;
  losses: number;
  /** Points scored minus points conceded. */
  goalAverage: number;
  points: number;
  rank: number;
  /** Number of players ranked in the session. */
  of: number;
}

/** Figures of a member over a period (a season, or every session). Byes are ignored. */
export interface MemberPeriodStats {
  /** Sessions of the period in which the member is ranked. */
  sessionsPlayed: number;
  /** Sessions of the period with at least one validated match. */
  sessionsTotal: number;
  played: number;
  wins: number;
  losses: number;
  points: number;
  pointsAgainst: number;
  /** Points scored minus points conceded. */
  goalAverage: number;
  /** Longest run of consecutive wins. */
  bestStreak: number;
  /** Consecutive wins up to the last match of the period. */
  currentStreak: number;
  /** Every session of the period, oldest first. */
  form: TrainingFormPointDto[];
  /** Partners of at least 3 matches, best win rate first. */
  partners: TrainingDuoDto[];
  /** Opponents of at least 3 matches, toughest (lowest win rate for the member) first. */
  opponents: TrainingDuoDto[];
  /** Sessions the member played, most recent first. */
  history: TrainingSessionLineDto[];
}

/** A player of the club ranking, as the target of another one. */
export interface TrainingClubTargetDto {
  rank: number;
  wins: number;
  goalAverage: number;
}

export interface TrainingMemberStatsDto extends MemberPeriodStats {
  memberId: string;
  name: string;
  /** The period: a season, or null for every session. */
  season: TrainingSeasonDto | null;
  /** Seasons to pick from, most recent first. */
  seasons: TrainingSeasonDto[];
  /** Rank in the club ranking of the period, null when the member is not in it. */
  clubRank: number | null;
  clubSize: number;
  /** The player to catch up with (the nearest above, or below for the first); null when none. */
  clubTarget: TrainingClubTargetDto | null;
  /** Computed over the whole history, whatever the period. */
  badges: TrainingBadgeDto[];
}

export interface TrainingAdminSession {
  code: string;
  password: string;
}

export interface TrainingParticipantSession {
  sessionCode: string;
  participantCode: string;
}

/** Codes of the club and member a player signed in with, kept for their next visit. */
export interface TrainingClubAccess {
  clubCode: string;
  memberCode: string;
}

/** Whom the club view in memory was loaded for, and when (ms since epoch). */
export interface TrainingClubViewOwner extends TrainingClubAccess {
  loadedAt: number;
}

/** The club view in memory was loaded for these codes: never show a member another one's view. */
export function isClubViewOf(
  owner: Nullable<TrainingClubViewOwner>,
  clubCode: string,
  memberCode: string,
): boolean {
  return owner?.clubCode === clubCode && owner.memberCode === memberCode;
}

/** Past (not open) sessions of a club view: the ones the next page starts after. */
export function loadedPastSessionCount(view: TrainingClubViewDto): number {
  return view.sessions.filter((session) => session.status !== 'OPEN').length;
}

export interface TrainingRequestStatus {
  trainingCreation: ApiCallStatus;
  updateTraining: ApiCallStatus;
  addMember: ApiCallStatus;
  renameMember: ApiCallStatus;
  regenerateMemberCode: ApiCallStatus;
  setAdminMember: ApiCallStatus;
  removeMember: ApiCallStatus;
  createSession: ApiCallStatus;
  closeSession: ApiCallStatus;
  checkinParticipant: ApiCallStatus;
  removeParticipant: ApiCallStatus;
  createTeam: ApiCallStatus;
  dissolveTeam: ApiCallStatus;
  generateRound: ApiCallStatus;
  cancelRound: ApiCallStatus;
  startMatch: ApiCallStatus;
  updateScore: ApiCallStatus;
  validateMatch: ApiCallStatus;
  adminUpdateScore: ApiCallStatus;
}

export interface TrainingState {
  training: ApiCall<Nullable<AdminTrainingDto>>;
  adminInformations: Nullable<TrainingAdminSession>;
  // Codes of the last session joined as a player, kept so that the player comes back to it without
  // typing them again.
  participantInformations: Nullable<TrainingParticipantSession>;
  // Club and member codes of the last club view opened, kept for the same reason.
  clubInformations: Nullable<TrainingClubAccess>;
  // Session and guest codes of the last guest sign-in, offered again on the next one.
  guestInformations: Nullable<TrainingParticipantSession>;
  /** The club view of the signed-in member: its sessions and their own part in each. */
  clubView: ApiCall<Nullable<TrainingClubViewDto>>;
  /** Codes and time of the club view in memory: pages reuse it instead of asking again. */
  clubViewOwner: Nullable<TrainingClubViewOwner>;
  /** HTTP status of the last club view failure, null without an answer (network). */
  clubViewErrorStatus: number | null;
  /** The next page of past sessions is being loaded. */
  clubViewMoreLoading: boolean;
  /** Why the last page of past sessions could not be loaded; kept apart so the list stays. */
  clubViewMoreError: Nullable<string>;
  requestStatus: TrainingRequestStatus;
  lastRequestedCode: Nullable<string>;

  sessions: ApiCall<TrainingSessionSummaryDto[]>;
  currentSession: ApiCall<Nullable<TrainingSessionAdminDto | TrainingSessionPublicDto>>;
  /** HTTP status of the failed public load: tells a wrong code from an unreachable server. */
  currentSessionErrorStatus: number | null;
  // Settings of the last session of the group, read to offer them again on the creation page. Kept
  // out of `currentSession`, which always holds the session being run.
  previousSessionSettings: ApiCall<Nullable<TrainingSessionAdminDto>>;
  // Participant just checked in: their code has to be given to them in person, the reducer derives
  // it by difference so that the page can show it large.
  lastCheckedInParticipant: Nullable<TrainingParticipantAdminDto>;
  /**
   * Participants as they were when the check-in was sent. The websocket broadcast of the new
   * participant usually arrives before the HTTP answer: compared to the session in memory, the
   * newcomer would already be there and never shown.
   */
  checkinBaseline: Nullable<TrainingParticipantAdminDto[]>;
  rounds: ApiCall<TrainingRoundDto[]>;
  currentRound: ApiCall<Nullable<TrainingRoundDto>>;
  leaderboard: ApiCall<TrainingLeaderboardEntryDto[]>;
  clubLeaderboard: ApiCall<TrainingClubLeaderboardEntryDto[]>;

  participantCurrentMatch: ApiCall<Nullable<TrainingCurrentMatchDto>>;
  /**
   * The app may have missed updates (back from the background, websocket reconnected): the score
   * shown may be stale, so its entry is locked until the player's current match is reloaded.
   */
  participantAwaitingResync: boolean;
  participantHistory: ApiCall<TrainingMatchDto[]>;

  /** Club ranking of the admin, over the season picked. */
  clubRanking: ApiCall<Nullable<TrainingClubRankingDto>>;
  /** Statistics of one member: read by the admin, or by the player themself. */
  memberStats: ApiCall<Nullable<TrainingMemberStatsDto>>;
  /** The member stats come from a live refresh of the player page (end of round, close). */
  memberStatsLive: boolean;
  /** HTTP status of the last member stats refusal (400: a season the server does not know). */
  memberStatsErrorStatus: number | null;
  /**
   * Season of the player's own stats asked last (null: the current one). The answers of an
   * earlier pick, still in flight, are dropped: the page waits for this one.
   */
  ownStatsSeasonId: string | null;
  /** Starting a manual season, or going back to automatic seasons. */
  manageSeason: ApiCall<null>;
}

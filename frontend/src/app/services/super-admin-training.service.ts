import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { Nullable } from 'src/app/models/nullable.model';
import { PaginatedDto } from 'src/app/services/super-admin-tournament.service';
import {
  PendingMatchesStrategy,
  TrainingClubLeaderboardEntryDto,
  TrainingLeaderboardEntryDto,
  TrainingRoundDto,
  TrainingSessionClosedBy,
  TrainingSessionPublicDto,
  TrainingSessionStatus,
} from 'src/app/store/training/training.models';

export interface SuperAdminTrainingSummaryDto {
  id: string;
  code: string;
  name: string;
  description?: string;
  /** Sessions not cancelled. */
  sessionsCount: number;
  openSessionsCount: number;
  membersCount: number;
  /** Validated matches of the non-cancelled sessions, byes excluded. */
  validatedMatchesCount: number;
  /** Date of the latest non-cancelled session. */
  lastSessionDate: Nullable<string>;
  createdAt: string;
}

export interface SuperAdminTrainingSearchParams {
  password: string;
  page: number;
  pageSize: number;
  search?: string;
  sortBy?: 'name' | 'code' | 'createdAt' | 'sessionsCount' | 'openSessionsCount';
  sortDir?: 'ASC' | 'DESC';
}

/** One session of a training, with its counts. */
export interface SuperAdminTrainingSessionRowDto {
  id: string;
  code: string;
  date: string;
  status: TrainingSessionStatus;
  closedAt: Nullable<string>;
  closedBy: Nullable<TrainingSessionClosedBy>;
  participantsCount: number;
  roundsCount: number;
  /** Byes excluded. */
  validatedMatchesCount: number;
  lastActivityAt: Nullable<string>;
  /** Status a restore would give back; null unless the session is cancelled. */
  restoreStatus: Nullable<TrainingSessionStatus>;
}

/** One member of a training, with their attendance (cancelled sessions left out). */
export interface SuperAdminTrainingMemberRowDto {
  id: string;
  name: string;
  /** The member who runs the group. */
  isAdmin: boolean;
  createdAt: string;
  sessionsPlayed: number;
  sessionsSinceJoined: number;
  matchesPlayed: number;
  lastSessionDate: Nullable<string>;
}

/** "Overview" tab of the super-admin training page. */
export interface SuperAdminTrainingOverviewDto {
  id: string;
  code: string;
  name: string;
  description?: string;
  createdAt: string;
  membersCount: number;
  /** Cancelled sessions left out. */
  sessionsCount: number;
  /** Cancelled sessions, still listed in the sessions history. */
  cancelledSessionsCount: number;
  /** Over the non-cancelled sessions, byes excluded. */
  validatedMatchesCount: number;
  /** Most recent open session. */
  openSession: Nullable<SuperAdminTrainingSessionRowDto>;
  /** The five most recent sessions, cancelled ones included. */
  recentSessions: SuperAdminTrainingSessionRowDto[];
}

/** A session with its rounds, as the public view shows it (no participant code). */
/** Whether the auto-close job would close an open session, by the job's own rules. */
export interface SuperAdminTrainingSessionAutoCloseDto {
  /** The job is switched on in the app settings. */
  enabled: boolean;
  idleHours: number;
  /** ISO instant from which the session counts as idle: its last activity plus the idle delay. */
  eligibleFrom: string;
  /** The idle delay is over. */
  idleElapsed: boolean;
  /** Round whose begun or unvalidated match keeps the session open once idle; null when none. */
  blockedByRound: Nullable<number>;
  /** Round closed along with the session, all its matches being validated; null when none. */
  closesRound: Nullable<number>;
  /** Round deleted along with closing the session, no match having begun; null when none. */
  dropsRound: Nullable<number>;
  /** The next run of the job closes the session. */
  eligible: boolean;
}

export interface SuperAdminTrainingSessionDetailDto {
  session: TrainingSessionPublicDto;
  rounds: TrainingRoundDto[];
  hasUnvalidatedMatchInLastRound: boolean;
  /** Only for an open session. */
  autoClose: Nullable<SuperAdminTrainingSessionAutoCloseDto>;
}

/** Club leaderboard over every non-cancelled session. */
export interface SuperAdminTrainingClubRankingDto {
  scope: 'CLUB';
  /** Session the leaderboard is read from; null when the training has none. */
  sessionCode: Nullable<string>;
  entries: TrainingClubLeaderboardEntryDto[];
}

/** Leaderboard of a single session. */
export interface SuperAdminTrainingSessionRankingDto {
  scope: 'SESSION';
  sessionCode: string;
  entries: TrainingLeaderboardEntryDto[];
}

export type SuperAdminTrainingRankingResultDto =
  SuperAdminTrainingClubRankingDto | SuperAdminTrainingSessionRankingDto;

/** Answer of a restore: the status the session went back to. */
interface SuperAdminSessionRestoreDto {
  status: TrainingSessionStatus;
}

@Injectable({ providedIn: 'root' })
export class SuperAdminTrainingService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.backBaseApiUrl;

  public search(
    params: SuperAdminTrainingSearchParams,
  ): Observable<PaginatedDto<SuperAdminTrainingSummaryDto>> {
    return this.http.post<PaginatedDto<SuperAdminTrainingSummaryDto>>(
      `${this.apiBaseUrl}/super-admin/trainings/search`,
      params,
    );
  }

  public getOverview(id: string, password: string): Observable<SuperAdminTrainingOverviewDto> {
    return this.http.post<SuperAdminTrainingOverviewDto>(
      `${this.apiBaseUrl}/super-admin/trainings/${id}/detail`,
      { password },
    );
  }

  /** Every session of the training, most recent first. */
  public getSessions(id: string, password: string): Observable<SuperAdminTrainingSessionRowDto[]> {
    return this.http.post<SuperAdminTrainingSessionRowDto[]>(
      `${this.apiBaseUrl}/super-admin/trainings/${id}/sessions`,
      { password },
    );
  }

  public getSessionDetail(
    sessionId: string,
    password: string,
  ): Observable<SuperAdminTrainingSessionDetailDto> {
    return this.http.post<SuperAdminTrainingSessionDetailDto>(
      `${this.apiBaseUrl}/super-admin/trainings/sessions/${sessionId}/detail`,
      { password },
    );
  }

  /** Every member of the training, sorted by name. */
  public getMembers(id: string, password: string): Observable<SuperAdminTrainingMemberRowDto[]> {
    return this.http.post<SuperAdminTrainingMemberRowDto[]>(
      `${this.apiBaseUrl}/super-admin/trainings/${id}/members`,
      { password },
    );
  }

  /** Club leaderboard without `sessionId`, else the leaderboard of that session. */
  public getRanking(
    id: string,
    sessionId: Nullable<string>,
    password: string,
  ): Observable<SuperAdminTrainingRankingResultDto> {
    return this.http.post<SuperAdminTrainingRankingResultDto>(
      `${this.apiBaseUrl}/super-admin/trainings/${id}/ranking`,
      sessionId ? { password, sessionId } : { password },
    );
  }

  public forceCloseSession(
    sessionId: string,
    pendingMatches: PendingMatchesStrategy,
    password: string,
  ): Observable<void> {
    return this.http.post<void>(
      `${this.apiBaseUrl}/super-admin/trainings/sessions/${sessionId}/force-close`,
      { password, pendingMatches },
    );
  }

  /** `confirmationCode` is the session code typed again by the super-admin. */
  public cancelSession(
    sessionId: string,
    confirmationCode: string,
    password: string,
  ): Observable<void> {
    return this.http.post<void>(
      `${this.apiBaseUrl}/super-admin/trainings/sessions/${sessionId}/cancel`,
      { password, confirmationCode },
    );
  }

  /** Gives back the status the session returned to. */
  public restoreSession(sessionId: string, password: string): Observable<TrainingSessionStatus> {
    return this.http
      .post<SuperAdminSessionRestoreDto>(
        `${this.apiBaseUrl}/super-admin/trainings/sessions/${sessionId}/restore`,
        { password },
      )
      .pipe(map(({ status }) => status));
  }

  public delete(ids: string[], password: string): Observable<void> {
    return this.http.post<void>(`${this.apiBaseUrl}/super-admin/trainings/delete`, {
      password,
      ids,
    });
  }

  public resetPassword(id: string, newPassword: string, password: string): Observable<void> {
    return this.http.post<void>(`${this.apiBaseUrl}/super-admin/trainings/${id}/password`, {
      password,
      newPassword,
    });
  }
}

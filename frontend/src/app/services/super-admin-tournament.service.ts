import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { GlobalRankingEntry } from 'src/app/models/global-ranking.model';
import { MatchesSessionDto } from 'src/app/models/matches-session.model';
import {
  CompetitionMode,
  SpecificTournamentConfig,
  TournamentConfigurationDetailsDto,
} from 'src/app/models/tournament-configuration-detail.model';
import { TournamentPlan } from 'src/app/models/tournament-plan.model';
import { TournamentStatus } from 'src/app/models/tournament-status.enum';
import { TournamentDto } from 'src/app/store/tournament/tournament.models';

export interface SuperAdminTournamentSummaryDto {
  id: string;
  code: string;
  name: string;
  status: TournamentStatus;
  competitionMode: CompetitionMode;
  date: string;
  teamsCount: number;
  /** Validated matches, byes excluded. */
  validatedMatchesCount: number;
  /** Every generated match, byes excluded. */
  totalMatchesCount: number;
  /** Latest match start or finish, else the activation; null before any. */
  lastActivityAt: string | null;
  /** Active tournament silent for more than 30 minutes (computed by the backend). */
  isStale: boolean;
  createdAt: string;
}

export interface PaginatedDto<T> {
  items: T[];
  total: number;
}

export interface SuperAdminTournamentSearchParams {
  password: string;
  page: number;
  pageSize: number;
  search?: string;
  status?: TournamentStatus;
  mode?: CompetitionMode;
  sortBy?: 'name' | 'code' | 'status' | 'date' | 'createdAt' | 'teamsCount';
  sortDir?: 'ASC' | 'DESC';
}

/** Match counts over every round of a tournament. */
export interface TournamentProgressDto {
  /** Latest round still holding a non-validated match, else the last round; null without rounds. */
  currentRound: number | null;
  totalMatches: number;
  /** Played matches validated by the admin (byes excluded). */
  validatedMatches: number;
  /** Played matches not validated yet (byes excluded). */
  pendingMatches: number;
  byeMatches: number;
}

/** "Overview" tab of the super-admin tournament page (`plan` and `tournamentStatus` are null). */
export interface SuperAdminTournamentOverviewDto extends TournamentDto {
  activatedAt: string | null;
  completedAt: string | null;
  /** When the last match was finished; null before any score. */
  lastScoreAt: string | null;
  progress: TournamentProgressDto;
  /** The first five teams of the global ranking. */
  topRanking: GlobalRankingEntry[];
}

/** One row of the "Teams" tab: the team with its stats from the global ranking. */
export interface SuperAdminTournamentTeamRowDto {
  id: string;
  number: number;
  name: string | null;
  code: string;
  players: string[];
  clubs: string[];
  played: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  section: string | null;
}

/** "Ranking" tab. */
export interface SuperAdminTournamentRankingDto {
  ranking: GlobalRankingEntry[];
  plan: TournamentPlan | null;
}

/** "Configuration" tab. */
export interface SuperAdminTournamentConfigurationDto {
  competitionMode: CompetitionMode;
  configuration: TournamentConfigurationDetailsDto;
  competitionConfiguration: SpecificTournamentConfig;
  plan: TournamentPlan | null;
  createdAt: string;
  activatedAt: string | null;
  completedAt: string | null;
}

@Injectable({ providedIn: 'root' })
export class SuperAdminTournamentService {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.backBaseApiUrl;

  public search(
    params: SuperAdminTournamentSearchParams,
  ): Observable<PaginatedDto<SuperAdminTournamentSummaryDto>> {
    return this.http.post<PaginatedDto<SuperAdminTournamentSummaryDto>>(
      `${this.apiBaseUrl}/super-admin/tournaments/search`,
      params,
    );
  }

  public getOverview(id: string, password: string): Observable<SuperAdminTournamentOverviewDto> {
    return this.http.post<SuperAdminTournamentOverviewDto>(
      `${this.apiBaseUrl}/super-admin/tournaments/${id}/detail`,
      { password },
    );
  }

  public getTeams(id: string, password: string): Observable<SuperAdminTournamentTeamRowDto[]> {
    return this.http.post<SuperAdminTournamentTeamRowDto[]>(
      `${this.apiBaseUrl}/super-admin/tournaments/${id}/teams`,
      { password },
    );
  }

  /** Same shape as the public sessions of a tournament, behind the super-admin password. */
  public getRounds(id: string, password: string): Observable<MatchesSessionDto[]> {
    return this.http.post<MatchesSessionDto[]>(
      `${this.apiBaseUrl}/super-admin/tournaments/${id}/rounds`,
      { password },
    );
  }

  public getRanking(id: string, password: string): Observable<SuperAdminTournamentRankingDto> {
    return this.http.post<SuperAdminTournamentRankingDto>(
      `${this.apiBaseUrl}/super-admin/tournaments/${id}/ranking`,
      { password },
    );
  }

  public getConfiguration(
    id: string,
    password: string,
  ): Observable<SuperAdminTournamentConfigurationDto> {
    return this.http.post<SuperAdminTournamentConfigurationDto>(
      `${this.apiBaseUrl}/super-admin/tournaments/${id}/configuration`,
      { password },
    );
  }

  public delete(ids: string[], password: string): Observable<void> {
    return this.http.post<void>(`${this.apiBaseUrl}/super-admin/tournaments/delete`, {
      password,
      ids,
    });
  }

  public changeStatus(ids: string[], status: TournamentStatus, password: string): Observable<void> {
    return this.http.post<void>(`${this.apiBaseUrl}/super-admin/tournaments/status`, {
      password,
      ids,
      status,
    });
  }

  public resetPassword(id: string, newPassword: string, password: string): Observable<void> {
    return this.http.post<void>(`${this.apiBaseUrl}/super-admin/tournaments/${id}/password`, {
      password,
      newPassword,
    });
  }
}
